import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ValidationError } from '../src/domain/leave.ts';
import type { LeaveRequest } from '../src/domain/leave.ts';
import type { LeaveData } from '../src/application/leave-repository.ts';
import { LeaveService } from '../src/application/leave-service.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';

const ayse = { id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' };
const can = { ...ayse, id: 'can', name: 'Can', leaveBalance: 0, managerId: 'mgr-2' };
const eski = { id: 'eski', name: 'Eski', email: 'eski@example.com', leaveBalance: 3 }; // yöneticisi yok

// Talebi yöneten herkeste mgr-1: ekip talepten değil çalışandan okunmalı.
const leave = (id: string, startDate: string, endDate: string, more: Partial<LeaveRequest> = {}): LeaveRequest => ({
  id, employeeId: 'ayse', startDate, endDate, type: 'Diğer', status: 'Tamamlandı', createdAt: '2026-05-01T00:00:00.000Z', managerId: 'mgr-1', ...more
});
const serviceWith = (requests: LeaveRequest[], more: Partial<LeaveData> = {}) =>
  new LeaveService(new MemoryLeaveRepository({ employees: [ayse, can, eski], requests, ...more }));
const absent = (service: LeaveService, managerId?: string) =>
  service.listAbsences('2026-06-08', '2026-06-12', managerId).map(a => a.request.id);

test('AC-1: every approved leave touching the range is listed, a day outside is not', () => {
  const service = serviceWith([
    leave('önce', '2026-06-04', '2026-06-07'),
    leave('kapsar', '2026-06-01', '2026-06-30'),
    leave('baştan', '2026-06-03', '2026-06-09'),
    leave('ilk-gün', '2026-06-05', '2026-06-08'),
    leave('içinde', '2026-06-09', '2026-06-10'),
    leave('sondan', '2026-06-11', '2026-06-16'),
    leave('son-gün', '2026-06-12', '2026-06-15'),
    leave('sonra', '2026-06-13', '2026-06-16')
  ]);
  assert.deepEqual(absent(service), ['kapsar', 'baştan', 'ilk-gün', 'içinde', 'sondan', 'son-gün']);
});

test('AC-2: only approved leave is listed', () => {
  const at = ['2026-06-09', '2026-06-09'] as const;
  const service = serviceWith([
    leave('bekleyen', ...at, { status: 'Beklemede' }),
    leave('ret', ...at, { status: 'Reddedildi' }),
    leave('iptal', ...at, { status: 'İptal Edildi' }),
    leave('yönetici-iptali', ...at, { status: 'İptal Edildi', days: 1, cancellationReason: 'x' }),
    leave('onaylı', ...at)
  ]);
  assert.deepEqual(absent(service), ['onaylı']);
});

test('AC-3: absences are ordered by start date, the same day keeps creation order', () => {
  const service = serviceWith([
    leave('c', '2026-06-10', '2026-06-10'), leave('b1', '2026-06-09', '2026-06-12', { employeeId: 'can' }),
    leave('b2', '2026-06-09', '2026-06-09'), leave('a', '2026-06-08', '2026-06-08')
  ]);
  assert.deepEqual(absent(service), ['a', 'b1', 'b2', 'c']);
});

test('AC-3: an absence carries its employee and the deducted days of the whole leave', () => {
  const requests = [leave('takvim', '2026-06-05', '2026-06-08'), leave('kayıtlı', '2026-06-12', '2026-06-15', { days: 2, employeeId: 'can' })];
  assert.deepEqual(serviceWith(requests).listAbsences('2026-06-08', '2026-06-12'), [
    { employee: ayse, request: requests[0], days: 4 }, { employee: can, request: requests[1], days: 2 }
  ]);
});

test('AC-4: balances show the stored balance and the working days of pending requests', () => {
  const service = serviceWith([
    leave('p1', '2026-06-05', '2026-06-08', { status: 'Beklemede' }), // 2 iş günü
    leave('p2', '2026-06-15', '2026-06-17', { status: 'Beklemede' }), // tatille 2 iş günü
    leave('onaylı', '2026-06-22', '2026-06-22'),
    leave('ret', '2026-06-23', '2026-06-23', { status: 'Reddedildi' }),
    leave('iptal', '2026-06-24', '2026-06-24', { status: 'İptal Edildi' }),
    leave('p3', '2026-06-25', '2026-06-25', { status: 'Beklemede', employeeId: 'eski' })
  ], { holidays: [{ date: '2026-06-16', name: 'Ek tatil' }] });
  assert.deepEqual(service.listBalances(), [
    { employee: ayse, pendingDays: 4 }, { employee: can, pendingDays: 0 }, { employee: eski, pendingDays: 1 }
  ]);
});

test('AC-5: the team is the current manager of the employee, without a manager everyone is shown', () => {
  const service = serviceWith(['ayse', 'can', 'eski'].map(employeeId => leave(employeeId, '2026-06-09', '2026-06-09', { employeeId })));
  const balances = (managerId?: string) => service.listBalances(managerId).map(b => b.employee.id);
  for (const list of [(m?: string) => absent(service, m), balances]) {
    assert.deepEqual(list(), ['ayse', 'can', 'eski']);
    assert.deepEqual(list('mgr-1'), ['ayse']);
    assert.deepEqual(list('mgr-2'), ['can']);
    assert.deepEqual(list(''), []);
  }
  service.updateEmployee('ayse', { managerId: 'mgr-2' });
  assert.deepEqual(absent(service, 'mgr-1'), []);
  assert.deepEqual(absent(service, 'mgr-2'), ['ayse', 'can']);
  assert.deepEqual(balances('mgr-2'), ['ayse', 'can']);
});

test('AC-6: an invalid range is refused', () => {
  for (const [start, end] of [['bad', '2026-06-12'], ['2026-06-08', '2026-06-31'], ['2026-06-12', '2026-06-08']]) {
    assert.throws(() => serviceWith([]).listAbsences(start, end), ValidationError);
  }
});

test('a request whose employee is not registered is left out', () => {
  assert.deepEqual(absent(serviceWith([leave('sahipsiz', '2026-06-09', '2026-06-09', { employeeId: 'yok' })])), []);
});

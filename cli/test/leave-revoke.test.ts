import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InvalidStateError, NotFoundError, UnauthorizedError, ValidationError } from '../src/domain/leave.ts';
import type { LeaveRequest } from '../src/domain/leave.ts';
import { LeaveService } from '../src/application/leave-service.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';

const ayse = { id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 20, managerId: 'mgr-1' };
const can = { ...ayse, id: 'can', name: 'Can' };

function setup(requests: LeaveRequest[] = []) {
  const repository = new MemoryLeaveRepository({ employees: [ayse, can], requests });
  const service = new LeaveService(repository);
  const approved = (start: string, end: string, employeeId = 'ayse') =>
    service.approveRequest(service.createLeaveRequest(employeeId, start, end, 'Diğer').id, 'mgr-1');
  const balance = () => service.getEmployee('ayse')!.leaveBalance;
  return { repository, service, approved, balance };
}

test('AC-1: revoking returns the deducted days and changes nothing else', () => {
  const { repository, service, approved, balance } = setup();
  service.updateEmployee('ayse', { leaveBalance: 15 }, 'Düzeltme');
  approved('2026-06-01', '2026-06-01');
  const target = approved('2026-06-05', '2026-06-08'); // cuma–pazartesi, 2 iş günü
  approved('2026-06-05', '2026-06-08', 'can');
  assert.equal(balance(), 12);
  const expected = repository.load();
  const before = Date.now();
  const revoked = service.revokeRequest(target.id, 'mgr-1', ' Proje ertelendi\n');
  const after = Date.now();
  const time = Date.parse(revoked.request.updatedAt!);
  assert.ok(before <= time && time <= after);
  assert.equal(revoked.balance, 14);
  expected.employees[0].leaveBalance = 14;
  expected.requests[1] = { ...target, status: 'İptal Edildi', days: 2, cancellationReason: 'Proje ertelendi', updatedAt: revoked.request.updatedAt };
  assert.deepEqual(revoked.request, expected.requests[1]);
  assert.deepEqual(repository.load(), expected);
});

test('AC-2: later holiday changes do not change the refund', () => {
  const { service, approved, balance } = setup();
  service.addHoliday('2026-06-03', 'Ek tatil');
  const a = approved('2026-06-01', '2026-06-05'); // 4 iş günü
  const b = approved('2026-06-08', '2026-06-10'); // 3 iş günü
  service.removeHoliday('2026-06-03');
  service.addHoliday('2026-06-09', 'Ek tatil');
  assert.equal(balance(), 13);
  assert.equal(service.revokeRequest(a.id, 'mgr-1', 'x').balance, 17);
  assert.equal(service.revokeRequest(b.id, 'mgr-1', 'x').balance, 20);
});

test('AC-2: a request approved before 0007 returns its calendar days', () => {
  const { service } = setup([{ id: 'eski', employeeId: 'ayse', startDate: '2026-06-05', endDate: '2026-06-08', type: 'Diğer', status: 'Tamamlandı', createdAt: '2026-05-01T00:00:00.000Z', managerId: 'mgr-1' }]);
  const { request, balance } = service.revokeRequest('eski', 'mgr-1', 'x');
  assert.deepEqual([request.days, balance], [4, 24]);
});

test('AC-3: only the manager of the request can revoke, and the state is not revealed to others', () => {
  const { repository, service, approved } = setup();
  const target = approved('2026-06-01', '2026-06-02');
  const pending = service.createLeaveRequest('ayse', '2026-06-03', '2026-06-03', 'Diğer');
  service.cancelRequest(pending.id, 'ayse');
  service.updateEmployee('ayse', { managerId: 'mgr-2' });
  const before = repository.load();
  for (const { id } of [target, pending]) {
    for (const other of ['mgr-2', 'mgr-3', 'ayse']) {
      assert.throws(() => service.revokeRequest(id, other, 'x'), UnauthorizedError);
    }
  }
  assert.deepEqual(repository.load(), before);
  assert.equal(service.revokeRequest(target.id, 'mgr-1', 'x').balance, 20);
});

test('AC-4: only an approved request can be revoked, and only once', () => {
  const { repository, service, approved } = setup();
  const create = (day: string) => service.createLeaveRequest('ayse', day, day, 'Diğer').id;
  const [pending, rejected, cancelled] = ['2026-06-01', '2026-06-02', '2026-06-03'].map(create);
  service.rejectRequest(rejected, 'mgr-1');
  service.cancelRequest(cancelled, 'ayse');
  const revoked = approved('2026-06-04', '2026-06-05').id;
  service.revokeRequest(revoked, 'mgr-1', 'x');
  const before = repository.load();
  for (const id of [pending, rejected, cancelled, revoked]) {
    assert.throws(() => service.revokeRequest(id, 'mgr-1', 'x'), InvalidStateError);
  }
  assert.throws(() => service.revokeRequest('yok', 'mgr-1', 'x'), NotFoundError);
  assert.deepEqual(repository.load(), before);
});

test('AC-4: a reason is required', () => {
  const { repository, service, approved } = setup();
  const { id } = approved('2026-06-01', '2026-06-02');
  const before = repository.load();
  for (const reason of ['', '  ', 'iki\nsatır']) {
    assert.throws(() => service.revokeRequest(id, 'mgr-1', reason), ValidationError);
  }
  assert.deepEqual(repository.load(), before);
});

test('AC-5: a past leave and a leave in progress can be revoked', () => {
  const { service, approved } = setup();
  const day = (offset: number) => new Date(Date.now() + offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  for (const [start, end] of [['2020-01-06', '2020-01-07'], [day(-7), day(7)]]) {
    assert.equal(service.revokeRequest(approved(start, end).id, 'mgr-1', 'x').balance, 20);
  }
});

test('AC-6: the dates are free again and the revoked request stays closed', () => {
  const { repository, service, approved, balance } = setup();
  const { id } = approved('2026-06-01', '2026-06-02');
  service.revokeRequest(id, 'mgr-1', 'x');
  const before = repository.load();
  assert.throws(() => service.approveRequest(id, 'mgr-1'), InvalidStateError);
  assert.throws(() => service.rejectRequest(id, 'mgr-1'), InvalidStateError);
  assert.throws(() => service.cancelRequest(id, 'ayse'), InvalidStateError);
  assert.deepEqual(repository.load(), before);
  approved('2026-06-01', '2026-06-02');
  assert.equal(balance(), 18);
});

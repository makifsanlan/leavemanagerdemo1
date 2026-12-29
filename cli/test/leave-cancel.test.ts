import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InvalidStateError, NotFoundError, UnauthorizedError, ValidationError } from '../src/domain/leave.ts';
import { LeaveService } from '../src/application/leave-service.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';

const ayse = { id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' };
const can = { ...ayse, id: 'can', name: 'Can' };

function setup() {
  const repository = new MemoryLeaveRepository({ employees: [ayse, can], requests: [] });
  const service = new LeaveService(repository);
  const create = (day: string, employeeId = 'ayse') => service.createLeaveRequest(employeeId, day, day, 'Diğer');
  return { repository, service, create };
}

test('AC-1: cancelling changes only the status and time of that request', () => {
  const { repository, service, create } = setup();
  create('2026-06-01');
  const target = create('2026-06-02');
  create('2026-06-02', 'can');
  const expected = repository.load();
  const before = Date.now();
  const cancelled = service.cancelRequest(target.id, 'ayse');
  const after = Date.now();
  const time = Date.parse(cancelled.updatedAt!);
  assert.ok(before <= time && time <= after);
  assert.deepEqual(cancelled, { ...target, status: 'İptal Edildi', updatedAt: cancelled.updatedAt });
  expected.requests[1] = cancelled;
  assert.deepEqual(repository.load(), expected);
});

test('AC-1: a pending request without a manager can be cancelled', () => {
  const request = { id: 'r1', employeeId: 'ayse', startDate: '2026-06-01', endDate: '2026-06-01', type: 'Diğer', status: 'Beklemede', createdAt: '2026-05-01T00:00:00.000Z' } as const;
  const service = new LeaveService(new MemoryLeaveRepository({ employees: [ayse], requests: [request] }));
  assert.equal(service.cancelRequest('r1', 'ayse').status, 'İptal Edildi');
});

test('AC-2: only the owner can cancel, and the state is not revealed to others', () => {
  const { repository, service, create } = setup();
  const pending = create('2026-06-01');
  const decided = create('2026-06-02');
  service.approveRequest(decided.id, 'mgr-1');
  const before = repository.load();
  for (const { id } of [pending, decided]) {
    for (const other of ['can', 'mgr-1']) {
      assert.throws(() => service.cancelRequest(id, other), UnauthorizedError);
    }
  }
  assert.deepEqual(repository.load(), before);
});

test('AC-3: a decided, cancelled or unknown request cannot be cancelled', () => {
  const { repository, service, create } = setup();
  const approved = create('2026-06-01');
  const rejected = create('2026-06-02');
  const cancelled = create('2026-06-03');
  service.approveRequest(approved.id, 'mgr-1');
  service.rejectRequest(rejected.id, 'mgr-1');
  service.cancelRequest(cancelled.id, 'ayse');
  const before = repository.load();
  for (const { id } of [approved, rejected, cancelled]) {
    assert.throws(() => service.cancelRequest(id, 'ayse'), InvalidStateError);
  }
  assert.throws(() => service.cancelRequest('yok', 'ayse'), NotFoundError);
  assert.deepEqual(repository.load(), before);
});

test('AC-4: cancelling keeps the balance and its history', () => {
  const { service, create } = setup();
  service.updateEmployee('ayse', { leaveBalance: 8 }, 'Düzeltme');
  const history = service.getBalanceHistory('ayse');
  service.cancelRequest(create('2026-06-01').id, 'ayse');
  assert.equal(service.getEmployee('ayse')!.leaveBalance, 8);
  assert.deepEqual(service.getBalanceHistory('ayse'), history);
});

test('AC-5: a cancelled request is out of the approval flow', () => {
  const { repository, service, create } = setup();
  const request = service.cancelRequest(create('2026-06-01').id, 'ayse');
  assert.deepEqual(service.getPendingRequests('mgr-1'), []);
  const before = repository.load();
  assert.throws(() => service.approveRequest(request.id, 'mgr-1'), InvalidStateError);
  assert.throws(() => service.rejectRequest(request.id, 'mgr-1'), InvalidStateError);
  assert.deepEqual(repository.load(), before);
  assert.equal(service.updateEmployee('ayse', { managerId: 'mgr-2' }).transferred, 0);
  assert.deepEqual(service.getEmployeeRequests('ayse'), [request]);
});

test('AC-6: the dates of a cancelled request are free, pending and finalized ones still block', () => {
  const { service, create } = setup();
  service.cancelRequest(create('2026-06-01').id, 'ayse');
  const again = create('2026-06-01');
  assert.throws(() => create('2026-06-01'), ValidationError);
  service.approveRequest(again.id, 'mgr-1');
  assert.throws(() => create('2026-06-01'), ValidationError);
});

test('AC-7: history lists every request of that employee in creation order', () => {
  const { service, create } = setup();
  assert.deepEqual(service.getEmployeeRequests('ayse'), []);
  // Tarih sırası bilerek ters: liste açılış sırasını korumalı.
  const ids = ['2026-06-04', '2026-06-03', '2026-06-02', '2026-06-01'].map(day => {
    create(day, 'can');
    return create(day).id;
  });
  service.approveRequest(ids[0], 'mgr-1');
  service.rejectRequest(ids[1], 'mgr-1');
  service.cancelRequest(ids[2], 'ayse');
  assert.deepEqual(service.getEmployeeRequests('ayse').map(r => [r.id, r.status]), [
    [ids[0], 'Tamamlandı'], [ids[1], 'Reddedildi'], [ids[2], 'İptal Edildi'], [ids[3], 'Beklemede']
  ]);
  assert.throws(() => service.getEmployeeRequests('yok'), NotFoundError);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InsufficientBalanceError, NotFoundError, UnauthorizedError, ValidationError } from '../src/domain/leave.ts';
import type { EmployeeUpdate } from '../src/domain/leave.ts';
import { LeaveService } from '../src/application/leave-service.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';

const ayse = { id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' };
const can = { ...ayse, id: 'can', name: 'Can' };

function setup() {
  const repository = new MemoryLeaveRepository({ employees: [ayse, can], requests: [] });
  return { repository, service: new LeaveService(repository) };
}

test('AC-1: each field is updated alone or together, everything else stays', () => {
  const cases: EmployeeUpdate[] = [
    { name: 'Ayşe Demir' }, { email: 'yeni@example.com' }, { managerId: 'mgr-2' },
    { name: 'Ayşe Demir', email: 'yeni@example.com', managerId: 'mgr-2' }
  ];
  for (const change of cases) {
    const { repository, service } = setup();
    assert.deepEqual(service.updateEmployee('ayse', change).employee, { ...ayse, ...change });
    assert.deepEqual(repository.load(), { employees: [{ ...ayse, ...change }, can], requests: [] });
  }
});

test('AC-2: an invalid update is refused as a whole', () => {
  const invalid: EmployeeUpdate[] = [{}, { name: undefined }, { managerId: 'ayse' }, { email: 'x' }, { name: ' ' }, { managerId: 'mgr 2' }];
  for (const change of invalid) {
    const { repository, service } = setup();
    const before = repository.load();
    const valid = Object.keys(change).length && !('name' in change) ? { name: 'Geçerli' } : {};
    assert.throws(() => service.updateEmployee('ayse', { ...valid, ...change }), ValidationError);
    assert.deepEqual(repository.load(), before);
  }
  assert.throws(() => setup().service.updateEmployee('yok', { name: 'A' }), NotFoundError);
});

test('AC-3, AC-5: balance changes are recorded per employee, oldest first', () => {
  const { service } = setup();
  service.updateEmployee('ayse', { leaveBalance: 20 }, ' Yıllık hak ');
  service.updateEmployee('can', { leaveBalance: 0 }, 'Düzeltme');
  service.updateEmployee('ayse', { leaveBalance: 18 }, 'Fazla girildi');
  const history = service.getBalanceHistory('ayse');
  assert.deepEqual(history.map(({ changedAt, ...rest }) => rest), [
    { employeeId: 'ayse', previousBalance: 10, newBalance: 20, reason: 'Yıllık hak' },
    { employeeId: 'ayse', previousBalance: 20, newBalance: 18, reason: 'Fazla girildi' }
  ]);
  for (const { changedAt } of history) assert.equal(new Date(changedAt).toISOString(), changedAt);
  assert.equal(service.getEmployee('ayse')!.leaveBalance, 18);
  assert.equal(service.getEmployee('can')!.leaveBalance, 0);
  assert.throws(() => service.getBalanceHistory('yok'), NotFoundError);
});

test('AC-4: a balance needs a valid new value and a reason, a reason needs a balance', () => {
  const cases: [EmployeeUpdate, string | undefined][] = [
    [{ leaveBalance: 12 }, undefined], [{ leaveBalance: 12 }, '  '], [{ leaveBalance: 12 }, 'iki\nsatır'],
    [{ name: 'Yeni' }, 'neden'], [{ leaveBalance: 10 }, 'aynı'],
    [{ leaveBalance: -1 }, 'x'], [{ leaveBalance: 1.5 }, 'x'], [{ leaveBalance: NaN }, 'x']
  ];
  for (const [change, reason] of cases) {
    const { repository, service } = setup();
    const before = repository.load();
    assert.throws(() => service.updateEmployee('ayse', change, reason), ValidationError);
    assert.deepEqual(repository.load(), before);
  }
});

test('AC-6: pending requests move to the new manager, decided ones and other employees do not', () => {
  const { service } = setup();
  const done = service.createLeaveRequest('ayse', '2026-06-01', '2026-06-01', 'Diğer');
  service.approveRequest(done.id, 'mgr-1');
  const rejected = service.createLeaveRequest('ayse', '2026-06-02', '2026-06-02', 'Diğer');
  service.rejectRequest(rejected.id, 'mgr-1');
  const pending = service.createLeaveRequest('ayse', '2026-06-03', '2026-06-03', 'Diğer');
  const other = service.createLeaveRequest('can', '2026-06-03', '2026-06-03', 'Diğer');

  assert.equal(service.updateEmployee('ayse', { managerId: 'mgr-2' }).transferred, 1);
  assert.deepEqual(service.getPendingRequests('mgr-1').map(r => r.id), [other.id]);
  assert.deepEqual(service.getPendingRequests('mgr-2').map(r => r.id), [pending.id]);
  assert.deepEqual(service.getAllRequests().filter(r => r.status !== 'Beklemede').map(r => r.managerId), ['mgr-1', 'mgr-1']);
  assert.throws(() => service.approveRequest(pending.id, 'mgr-1'), UnauthorizedError);
  assert.throws(() => service.rejectRequest(pending.id, 'mgr-1'), UnauthorizedError);
  assert.equal(service.approveRequest(pending.id, 'mgr-2').status, 'Tamamlandı');
});

test('AC-7: a balance lowered below a pending request blocks its approval', () => {
  const { service } = setup();
  const request = service.createLeaveRequest('ayse', '2026-06-01', '2026-06-05', 'Diğer');
  service.updateEmployee('ayse', { leaveBalance: 4 }, 'Düzeltme');
  assert.throws(() => service.approveRequest(request.id, 'mgr-1'), InsufficientBalanceError);
  assert.equal(service.getEmployee('ayse')!.leaveBalance, 4);
});

test('AC-6: a pending request without a manager goes to the first assigned manager', () => {
  const { managerId, ...unmanaged } = ayse;
  const service = new LeaveService(new MemoryLeaveRepository({ employees: [unmanaged], requests: [] }));
  const request = service.createLeaveRequest('ayse', '2026-06-01', '2026-06-01', 'Diğer');
  assert.equal(service.updateEmployee('ayse', { managerId }).transferred, 1);
  assert.equal(service.approveRequest(request.id, managerId).status, 'Tamamlandı');
});

test('AC-1, AC-3, AC-6: all four fields in one update apply together', () => {
  const { service } = setup();
  const request = service.createLeaveRequest('ayse', '2026-06-01', '2026-06-01', 'Diğer');
  const change = { name: 'Ayşe Demir', email: 'yeni@example.com', managerId: 'mgr-2', leaveBalance: 20 };
  assert.deepEqual(service.updateEmployee('ayse', change, 'Yıllık hak'), { employee: { ...ayse, ...change }, transferred: 1 });
  assert.deepEqual(service.getEmployee('ayse'), { ...ayse, ...change });
  assert.deepEqual(service.getPendingRequests('mgr-2').map(r => r.id), [request.id]);
  assert.deepEqual(service.getBalanceHistory('ayse').map(c => [c.previousBalance, c.newBalance]), [[10, 20]]);
});

test('PB-3 (spec 0005): a balance change is stamped with the time of the update', () => {
  const { service } = setup();
  const before = Date.now();
  service.updateEmployee('ayse', { leaveBalance: 20 }, 'Yıllık hak');
  const after = Date.now();
  const changedAt = Date.parse(service.getBalanceHistory('ayse')[0].changedAt);
  assert.ok(before <= changedAt && changedAt <= after);
});

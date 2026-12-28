import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  InsufficientBalanceError, InvalidStateError, UnauthorizedError, ValidationError
} from '../src/domain/leave.ts';
import { LeaveService } from '../src/application/leave-service.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';

test('AC-1: employee can create a valid leave request with sufficient balance, status becomes Beklemede', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-03', 'Yıllık İzin');
  
  assert.equal(request.status, 'Beklemede');
  assert.equal(request.employeeId, 'emp-1');
  assert.equal(request.type, 'Yıllık İzin');
});

test('AC-2: creating leave request with insufficient balance throws error and is rejected', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  // emp-1 has 15 days balance. Request 20 days.
  assert.throws(() => {
    service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-20', 'Yıllık İzin');
  }, /Yetersiz bakiye/);
});

test('AC-3: manager can list pending requests and approve one', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-02', 'Yıllık İzin'); // 2 days
  
  const pending = service.getPendingRequests('mgr-1');
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, request.id);

  const approved = service.approveRequest(request.id, 'mgr-1');
  assert.equal(approved.status, 'Tamamlandı');
});

test('AC-4: approved requests are deducted from balance and status becomes Tamamlandı', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  const initialBalance = service.getEmployee('emp-1')!.leaveBalance; // 15
  const request = service.createLeaveRequest('emp-1', '2026-07-01', '2026-07-03', 'Hastalık İzni'); // 3 days (1st, 2nd, 3rd)
  
  service.approveRequest(request.id, 'mgr-1');
  
  const updatedEmployee = service.getEmployee('emp-1')!;
  assert.equal(updatedEmployee.leaveBalance, initialBalance - 3);
  
  const allReqs = service.getAllRequests();
  const targetReq = allReqs.find(r => r.id === request.id);
  assert.equal(targetReq?.status, 'Tamamlandı');
});

test('AC-5: manager can reject a request and status becomes Reddedildi', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  const request = service.createLeaveRequest('emp-1', '2026-08-01', '2026-08-05', 'Mazeret İzni');
  
  const rejected = service.rejectRequest(request.id, 'mgr-1', 'Yoğun dönem');
  assert.equal(rejected.status, 'Reddedildi');
  assert.equal(rejected.rejectionReason, 'Yoğun dönem');
});

const newService = () => new LeaveService(new MemoryLeaveRepository());

test('AC-1: invalid, non-existent and reversed dates are rejected and nothing is stored', () => {
  const service = newService();
  for (const [start, end] of [['abc', '2026-06-01'], ['2026-02-30', '2026-03-01'], ['2026-02-25', '2026-02-30'], ['2026-06-10', '2026-06-01']]) {
    assert.throws(() => service.createLeaveRequest('emp-1', start, end, 'Diğer'), ValidationError);
  }
  assert.equal(service.getAllRequests().length, 0);
});

test('AC-1: requests created back to back get distinct ids and are both kept', () => {
  const service = newService();
  const a = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-02', 'Diğer');
  const b = service.createLeaveRequest('emp-1', '2026-07-01', '2026-07-02', 'Diğer');
  assert.notEqual(a.id, b.id);
  assert.equal(service.getAllRequests().length, 2);
});

test('AC-2: the whole balance can be used, one day more cannot', () => {
  const service = newService();
  assert.throws(() => service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-16', 'Diğer'), InsufficientBalanceError);
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-15', 'Diğer');
  service.approveRequest(request.id, 'mgr-1');
  assert.equal(service.getEmployee('emp-1')!.leaveBalance, 0);
});

test('AC-3 / AC-5: only the assigned manager can list, approve or reject', () => {
  const service = newService();
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-02', 'Diğer');
  assert.equal(service.getPendingRequests('mgr-2').length, 0);
  for (const id of ['mgr-2', 'emp-1']) {
    assert.throws(() => service.approveRequest(request.id, id), UnauthorizedError);
    assert.throws(() => service.rejectRequest(request.id, id), UnauthorizedError);
  }
  assert.equal(service.getAllRequests()[0].status, 'Beklemede');
  assert.equal(service.getEmployee('emp-1')!.leaveBalance, 15);
});

test('AC-3: a request without an assigned manager cannot be decided', () => {
  const service = newService();
  service.addEmployee({ id: 'emp-2', name: 'Test', email: 'test@example.com', leaveBalance: 5 });
  const request = service.createLeaveRequest('emp-2', '2026-06-01', '2026-06-02', 'Diğer');
  assert.throws(() => service.approveRequest(request.id, 'mgr-1'), UnauthorizedError);
});

test('AC-4: a decided request cannot be decided again, so the balance drops once', () => {
  const service = newService();
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-02', 'Diğer');
  service.approveRequest(request.id, 'mgr-1');
  assert.throws(() => service.approveRequest(request.id, 'mgr-1'), InvalidStateError);
  assert.throws(() => service.rejectRequest(request.id, 'mgr-1'), InvalidStateError);
  assert.equal(service.getEmployee('emp-1')!.leaveBalance, 13);
});

test('AC-4: approval rechecks the balance, so two pending requests cannot make it negative', () => {
  const service = newService();
  const a = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-10', 'Diğer');
  const b = service.createLeaveRequest('emp-1', '2026-07-01', '2026-07-10', 'Diğer');
  service.approveRequest(a.id, 'mgr-1');
  assert.throws(() => service.approveRequest(b.id, 'mgr-1'), InsufficientBalanceError);
  assert.equal(service.getEmployee('emp-1')!.leaveBalance, 5);
  assert.deepEqual(service.getPendingRequests().map(r => r.id), [b.id]);
});

test('AC-5: rejecting leaves the balance unchanged', () => {
  const service = newService();
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-02', 'Diğer');
  service.rejectRequest(request.id, 'mgr-1');
  assert.equal(service.getEmployee('emp-1')!.leaveBalance, 15);
});

test('AC-6: a request overlapping a pending or completed one is refused', () => {
  const service = newService();
  const first = service.createLeaveRequest('emp-1', '2026-06-03', '2026-06-05', 'Diğer');
  const overlaps = [['2026-06-03', '2026-06-05'], ['2026-06-01', '2026-06-03'], ['2026-06-05', '2026-06-06'], ['2026-06-04', '2026-06-04'], ['2026-06-01', '2026-06-07']];
  const assertRefused = () => {
    for (const [start, end] of overlaps) {
      assert.throws(() => service.createLeaveRequest('emp-1', start, end, 'Diğer'), ValidationError);
    }
  };
  assertRefused();
  service.approveRequest(first.id, 'mgr-1');
  assertRefused();
  assert.equal(service.getAllRequests().length, 1);
  assert.equal(service.getEmployee('emp-1')!.leaveBalance, 12);
});

test('AC-6: adjacent days, rejected requests and other employees do not block', () => {
  const service = newService();
  const first = service.createLeaveRequest('emp-1', '2026-06-03', '2026-06-05', 'Diğer');
  service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-02', 'Diğer');
  service.createLeaveRequest('emp-1', '2026-06-06', '2026-06-06', 'Diğer');
  service.addEmployee({ id: 'emp-2', name: 'Test', email: 'test@example.com', leaveBalance: 5, managerId: 'mgr-1' });
  service.createLeaveRequest('emp-2', '2026-06-03', '2026-06-05', 'Diğer');
  service.rejectRequest(first.id, 'mgr-1');
  service.createLeaveRequest('emp-1', '2026-06-03', '2026-06-05', 'Diğer');
  assert.equal(service.getAllRequests().length, 5);
});

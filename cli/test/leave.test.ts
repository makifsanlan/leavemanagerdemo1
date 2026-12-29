import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LeaveService } from '../src/application/leave-service.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';

test('LeaveService: talep oluşturma', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-03', 'Yıllık İzin');
  
  assert.equal(request.status, 'Beklemede');
  assert.equal(request.employeeId, 'emp-1');
  assert.equal(request.type, 'Yıllık İzin');
});

test('LeaveService: bakiye kontrolü (yetersiz bakiye hatası)', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  // emp-1 has 15 days balance. Requesting 20 days should throw.
  assert.throws(() => {
    service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-26', 'Yıllık İzin');
  }, /Yetersiz bakiye/);
});

test('LeaveService: talep onaylama', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-02', 'Yıllık İzin');
  const initialBalance = service.getEmployee('emp-1')!.leaveBalance;

  const approved = service.approveRequest(request.id, 'mgr-1');
  
  assert.equal(approved.status, 'Tamamlandı');
  assert.equal(service.getEmployee('emp-1')!.leaveBalance, initialBalance - 2);
});

test('LeaveService: talep reddetme', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  const request = service.createLeaveRequest('emp-1', '2026-08-01', '2026-08-03', 'Mazeret İzni');
  
  const rejected = service.rejectRequest(request.id, 'mgr-1', 'Uygun değil');
  
  assert.equal(rejected.status, 'Reddedildi');
  assert.equal(rejected.rejectionReason, 'Uygun değil');
});

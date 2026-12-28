import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ValidationError } from '../src/domain/leave.ts';
import { LeaveService } from '../src/application/leave-service.ts';
import { JsonLeaveRepository } from '../src/infrastructure/json-leave-repository.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';

const valid = { id: 'emp-2', name: 'Ayşe Demir', email: 'ayse@example.com', leaveBalance: 14, managerId: 'mgr-1' };

function setup() {
  const repository = new MemoryLeaveRepository();
  return { repository, service: new LeaveService(repository) };
}

function assertRejected(change: Partial<typeof valid>, message: RegExp) {
  const { repository, service } = setup();
  assert.throws(() => service.registerEmployee({ ...valid, ...change }), e => {
    assert.ok(e instanceof ValidationError);
    assert.match(e.message, message);
    return true;
  });
  assert.equal(repository.hasSavedData(), false);
}

test('AC-2: a registered id is refused and the existing employee stays as it was', () => {
  const { service } = setup();
  service.registerEmployee(valid);
  assert.throws(
    () => service.registerEmployee({ ...valid, name: 'Başka', leaveBalance: 99, managerId: 'mgr-9' }),
    /zaten kayıtlı/
  );
  assert.deepEqual(service.listEmployees(), [valid]);
});

test('AC-3: negative, fractional and non-numeric balances are refused, zero is accepted', () => {
  for (const leaveBalance of [-1, 1.5, NaN, Infinity]) assertRejected({ leaveBalance }, /Geçersiz bakiye/);
  const { service } = setup();
  assert.equal(service.registerEmployee({ ...valid, leaveBalance: 0 }).leaveBalance, 0);
});

test('AC-4: an employee cannot be their own manager', () => {
  assertRejected({ managerId: valid.id }, /kendi yöneticisi olamaz/);
});

test('AC-5: invalid id, name, email and manager are refused and nothing is stored', () => {
  for (const id of ['', 'emp 2', 'çalışan', 'emp|2']) assertRejected({ id }, /Geçersiz çalışan kimliği/);
  for (const name of ['', '   ', 'Ayşe\nDemir']) assertRejected({ name }, /Geçersiz ad/);
  for (const email of ['', 'ayse', 'ayse@example', 'a b@example.com', 'a@b@example.com']) assertRejected({ email }, /Geçersiz e-posta/);
  for (const managerId of ['', 'mgr 1']) assertRejected({ managerId }, /Geçersiz yönetici kimliği/);
});

test('AC-7: the first registration replaces the sample employee, later ones keep what is there', () => {
  const { service } = setup();
  service.registerEmployee(valid);
  service.registerEmployee({ ...valid, id: 'emp-3' });
  assert.deepEqual(service.listEmployees().map(e => e.id), ['emp-2', 'emp-3']);
});

test('AC-7: with saved data the sample employee and the requests are kept', () => {
  const { service } = setup();
  const request = service.createLeaveRequest('emp-1', '2026-06-01', '2026-06-02', 'Diğer');
  service.registerEmployee(valid);
  assert.deepEqual(service.listEmployees().map(e => e.id), ['emp-1', 'emp-2']);
  assert.deepEqual(service.getAllRequests(), [request]);
});

test('AC-7: a data file that cannot be inspected is an error, never "no data yet"', () => {
  // Boş karakterli yol her platformda ENOENT dışında bir erişim hatası üretir.
  const repository = new JsonLeaveRepository('veri\0.json');
  assert.throws(() => repository.hasSavedData());
  assert.throws(() => new LeaveService(repository).registerEmployee(valid));
});

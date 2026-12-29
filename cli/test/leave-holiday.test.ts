import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countWorkingDays, InsufficientBalanceError, LEAVE_TYPES, NotFoundError, requestDays, ValidationError } from '../src/domain/leave.ts';
import { LeaveService } from '../src/application/leave-service.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';

// 2026-06-05 cuma, 2026-06-08 pazartesi.
const ayse = { id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' };

function setup(leaveBalance = 10) {
  const repository = new MemoryLeaveRepository({ employees: [{ ...ayse, leaveBalance }], requests: [] });
  const service = new LeaveService(repository);
  const create = (start: string, end: string) => service.createLeaveRequest('ayse', start, end, 'Diğer');
  const balance = () => service.getEmployee('ayse')!.leaveBalance;
  return { repository, service, create, balance };
}

test('AC-1: Friday to Monday costs two days for every leave type', () => {
  for (const type of LEAVE_TYPES) {
    const { service, balance } = setup();
    const request = service.createLeaveRequest('ayse', '2026-06-05', '2026-06-08', type);
    assert.equal(service.approveRequest(request.id, 'mgr-1').days, 2);
    assert.equal(balance(), 8);
  }
});

test('AC-2: a fixed or added holiday on a weekday is not counted', () => {
  // Her biri hafta içine geldiği bir yılda.
  for (const day of ['2026-01-01', '2026-04-23', '2026-05-01', '2026-05-19', '2026-07-15', '2027-08-30', '2026-10-29']) {
    assert.equal(countWorkingDays(day, day, []), 0, day);
  }
  assert.equal(countWorkingDays('2026-06-01', '2026-06-05', []), 5);
  assert.equal(countWorkingDays('2026-06-01', '2026-06-05', [{ date: '2026-06-03', name: 'Ek tatil' }]), 4);
});

test('AC-2: a holiday on a weekend is not deducted twice', () => {
  assert.equal(countWorkingDays('2026-06-05', '2026-06-08', [{ date: '2026-06-06', name: 'Ek tatil' }]), 2);
  assert.equal(countWorkingDays('2026-08-28', '2026-08-31', []), 2); // 30 Ağustos 2026 pazar
});

test('AC-3: a request without a working day is refused', () => {
  const { repository, create } = setup();
  const before = repository.load();
  for (const [start, end] of [['2026-06-06', '2026-06-07'], ['2026-06-06', '2026-06-06'], ['2026-10-29', '2026-10-29']]) {
    assert.throws(() => create(start, end), (e: Error) => e instanceof ValidationError && /iş günü yok/.test(e.message));
  }
  assert.deepEqual(repository.load(), before);
});

test('AC-3: a pending request left without a working day cannot be approved, only closed', () => {
  const { repository, service, create } = setup();
  const [a, b] = [create('2026-06-03', '2026-06-03'), create('2026-06-04', '2026-06-04')];
  service.addHoliday('2026-06-03', 'Ek tatil');
  service.addHoliday('2026-06-04', 'Ek tatil');
  const before = repository.load();
  assert.throws(() => service.approveRequest(a.id, 'mgr-1'), /iş günü yok/);
  assert.deepEqual(repository.load(), before);
  assert.equal(service.rejectRequest(a.id, 'mgr-1').status, 'Reddedildi');
  assert.equal(service.cancelRequest(b.id, 'ayse').status, 'İptal Edildi');
});

test('AC-4: the balance is checked in working days when requesting', () => {
  const { service, create, balance } = setup(5);
  assert.throws(() => create('2026-06-05', '2026-06-12'), InsufficientBalanceError); // 6 iş günü
  service.approveRequest(create('2026-06-05', '2026-06-11').id, 'mgr-1'); // 5 iş günü, 7 takvim günü
  assert.equal(balance(), 0);
});

test('AC-4: approval checks the working days of that moment', () => {
  const { repository, service, create, balance } = setup(2);
  service.addHoliday('2026-06-03', 'Ek tatil');
  const request = create('2026-06-02', '2026-06-04'); // tatille 2, tatilsiz 3 iş günü
  service.removeHoliday('2026-06-03');
  const before = repository.load();
  assert.throws(() => service.approveRequest(request.id, 'mgr-1'), InsufficientBalanceError);
  assert.deepEqual(repository.load(), before);
  service.addHoliday('2026-06-03', 'Ek tatil');
  service.approveRequest(request.id, 'mgr-1');
  assert.equal(balance(), 0);
});

test('AC-5: holidays are listed by year in date order, together with the fixed ones', () => {
  const { service } = setup();
  service.addHoliday('2026-05-27', ' Kurban Bayramı ');
  service.addHoliday('2026-03-20', 'Ramazan Bayramı');
  service.addHoliday('2027-03-10', 'Ramazan Bayramı');
  assert.deepEqual(service.listHolidays('2026').map(h => h.date), [
    '2026-01-01', '2026-03-20', '2026-04-23', '2026-05-01', '2026-05-19', '2026-05-27', '2026-07-15', '2026-08-30', '2026-10-29'
  ]);
  assert.deepEqual(service.listHolidays('2026')[5], { date: '2026-05-27', name: 'Kurban Bayramı' });
  assert.deepEqual(service.removeHoliday('2026-03-20'), { date: '2026-03-20', name: 'Ramazan Bayramı' });
  assert.equal(service.listHolidays('2026').length, 8);
  assert.equal(service.listHolidays('2027').length, 8);
});

test('AC-5: invalid holiday changes are refused, a weekend holiday is allowed', () => {
  const { repository, service } = setup();
  service.addHoliday('2026-06-06', 'Cumartesi');
  const before = repository.load();
  for (const [date, name] of [['2026-02-30', 'Ad'], ['bad', 'Ad'], ['2026-06-03', ' '], ['2026-06-03', 'iki\nsatır'], ['2026-06-06', 'Tekrar'], ['2026-10-29', 'Sabit']]) {
    assert.throws(() => service.addHoliday(date, name), ValidationError, `${date} ${name}`);
  }
  assert.throws(() => service.removeHoliday('2026-10-29'), ValidationError);
  assert.throws(() => service.removeHoliday('bad'), ValidationError);
  assert.throws(() => service.removeHoliday('2026-06-03'), NotFoundError);
  for (const year of ['26', 'abcd', '20260']) assert.throws(() => service.listHolidays(year), ValidationError);
  assert.deepEqual(repository.load(), before);
});

test('AC-6: holiday changes move pending requests only', () => {
  const { service, create, balance } = setup();
  service.updateEmployee('ayse', { leaveBalance: 12 }, 'Düzeltme');
  const history = service.getBalanceHistory('ayse');
  const approved = create('2026-06-01', '2026-06-03');
  create('2026-06-04', '2026-06-08');
  service.approveRequest(approved.id, 'mgr-1');
  const days = () => service.getAllRequests().map(r => requestDays(r, service.getAddedHolidays()));
  assert.deepEqual(days(), [3, 3]);
  service.addHoliday('2026-06-02', 'Ek tatil');
  service.addHoliday('2026-06-04', 'Ek tatil');
  assert.deepEqual(days(), [3, 2]);
  assert.equal(balance(), 9);
  service.removeHoliday('2026-06-04');
  assert.deepEqual(days(), [3, 3]);
  assert.equal(balance(), 9);
  assert.deepEqual(service.getBalanceHistory('ayse'), history);
});

test('a first holiday does not store the sample employee, later employees keep the holiday', () => {
  const service = new LeaveService(new MemoryLeaveRepository());
  service.addHoliday('2026-05-27', 'Kurban Bayramı');
  assert.deepEqual(service.listEmployees(), []);
  service.registerEmployee(ayse);
  assert.deepEqual(service.listEmployees(), [ayse]);
  assert.deepEqual(service.getAddedHolidays(), [{ date: '2026-05-27', name: 'Kurban Bayramı' }]);
});

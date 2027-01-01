import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorize } from '../src/application/access-policy.ts';
import type { Role } from '../src/domain/account.ts';

const account = (id: string, role: Role, temporary = false) => ({ id, role, temporary, passwordHash: '' });
// emp-1 eskiden mgr-1'e bağlıydı, şimdi mgr-2'ye bağlı.
const managerOf = (id: string) => ({ 'emp-1': 'mgr-2', 'emp-2': 'mgr-1' })[id];

test('AC-8: only the manager role decides, and only in its own name', () => {
  for (const role of ['Çalışan', 'İK'] as const) {
    assert.throws(() => authorize(account('mgr-1', role), 'manager', {}, managerOf), /Yönetici rolü/);
    assert.throws(() => authorize(account('mgr-1', role), 'manager', { manager: 'mgr-1' }, managerOf), /Yönetici rolü/);
  }
  const manager = account('mgr-1', 'Yönetici');
  assert.equal(authorize(manager, 'manager', {}, managerOf).manager, 'mgr-1');
  assert.equal(authorize(manager, 'manager', { manager: 'mgr-1' }, managerOf).manager, 'mgr-1');
  assert.throws(() => authorize(manager, 'manager', { manager: 'mgr-2' }, managerOf), /adına işlem yapamazsınız/);
});

test('AC-7: every role acts on its own requests only', () => {
  for (const role of ['Çalışan', 'Yönetici', 'İK'] as const) {
    assert.equal(authorize(account('emp-1', role), 'self', {}, managerOf).employee, 'emp-1');
    assert.throws(() => authorize(account('emp-1', role), 'self', { employee: 'emp-2' }, managerOf), /adına işlem yapamazsınız/);
  }
});

test('AC-9: a record is visible to its owner, the current manager and HR', () => {
  const view = (id: string, role: Role, employee?: string) => authorize(account(id, role), 'view', { employee }, managerOf).employee;
  assert.equal(view('emp-1', 'Çalışan'), 'emp-1');
  assert.equal(view('mgr-2', 'Yönetici', 'emp-1'), 'emp-1');
  assert.equal(view('hr-1', 'İK', 'emp-1'), 'emp-1');
  assert.throws(() => view('mgr-1', 'Yönetici', 'emp-1'), /göremezsiniz/);
  assert.throws(() => view('mgr-2', 'Çalışan', 'emp-1'), /göremezsiniz/);
  assert.throws(() => view('emp-2', 'Çalışan', 'emp-1'), /göremezsiniz/);
});

test('AC-6: a temporary password opens nothing but the password change', () => {
  const temporary = account('hr-1', 'İK', true);
  for (const access of ['login', 'self', 'manager', 'view', 'hr'] as const) {
    assert.throws(() => authorize(temporary, access, {}, managerOf), /Parolanız geçici/);
  }
  assert.deepEqual(authorize(temporary, 'password', {}, managerOf), {});
});

test('AC-5: HR commands need the HR role', () => {
  for (const role of ['Çalışan', 'Yönetici'] as const) {
    assert.throws(() => authorize(account('x-1', role), 'hr', {}, managerOf), /İK rolü/);
  }
  assert.deepEqual(authorize(account('x-1', 'İK'), 'hr', {}, managerOf), {});
});

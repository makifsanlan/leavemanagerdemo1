import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorize } from '../src/application/access-policy.ts';
import type { Role } from '../src/domain/account.ts';

const account = (id: string, role: Role, temporary = false) => ({ id, role, temporary, passwordHash: '' });
const report = (id: string, role: Role, manager?: string) => authorize(account(id, role), 'team', { manager }, () => undefined).manager;

test('AC-4: HR reports on everyone or on the given team', () => {
  assert.equal(report('hr-1', 'İK'), undefined);
  assert.equal(report('hr-1', 'İK', 'mgr-1'), 'mgr-1');
});

test('AC-5: a manager reports only on their own team', () => {
  assert.equal(report('mgr-1', 'Yönetici'), 'mgr-1');
  assert.equal(report('mgr-1', 'Yönetici', 'mgr-1'), 'mgr-1');
  for (const other of ['mgr-2', '']) assert.throws(() => report('mgr-1', 'Yönetici', other), /adına işlem yapamazsınız/);
});

test('AC-6: the employee role gets no report', () => {
  for (const manager of [undefined, 'mgr-1', 'emp-1']) {
    assert.throws(() => report('emp-1', 'Çalışan', manager), /Yönetici veya İK rolü/);
  }
});

test('a temporary password opens no role-based command', () => {
  for (const access of ['team', 'hr', 'accounts'] as const) {
    assert.throws(() => authorize(account('hr-1', 'İK', true), access, {}, () => undefined), /Parolanız geçici/);
  }
});

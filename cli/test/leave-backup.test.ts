import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { JsonLeaveRepository } from '../src/infrastructure/json-leave-repository.ts';

const withBalance = (leaveBalance: number) =>
  ({ employees: [{ id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance, managerId: 'mgr-1' }], requests: [] });

function workspace(t: TestContext) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-backup-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  const repository = new JsonLeaveRepository(file);
  const saveUpTo = (from: number, to: number) => {
    for (let i = from; i <= to; i++) repository.save(withBalance(i));
  };
  const ids = () => repository.listBackups().map(b => b.id);
  return { dir, file, backups: `${file}.backups`, repository, saveUpTo, ids };
}

test('AC-3: the 21st backup removes only the oldest one and leaves other files alone', t => {
  const { backups, saveUpTo, ids } = workspace(t);
  saveUpTo(0, 1);
  const others = ['00000000T000000000Z.json', '20000101T000000000Z.json.bak', 'not.txt'];
  for (const name of others) writeFileSync(path.join(backups, name), 'x');
  saveUpTo(2, 20);
  const twenty = ids();
  assert.equal(twenty.length, 20);
  saveUpTo(21, 21);
  assert.deepEqual(ids().slice(1), twenty.slice(0, 19));
  assert.equal(ids().length, 20);
  assert.deepEqual(readdirSync(backups).filter(n => others.includes(n)).sort(), others);
});

test('AC-3: backups taken at the same moment or after the clock went back stay in order', t => {
  const { repository, saveUpTo, ids } = workspace(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 30, 10, 15, 2, 123) });
  saveUpTo(0, 2);
  t.mock.timers.setTime(Date.UTC(2026, 0, 1));
  saveUpTo(3, 3);
  assert.deepEqual(ids(), ['20261230T101502125Z', '20261230T101502124Z', '20261230T101502123Z']);
  repository.restoreBackup(ids()[0]);
  assert.deepEqual(repository.load(), withBalance(2));
});

test('AC-6: the oldest of twenty backups can be restored, and the restore undone', t => {
  const { file, backups, repository, saveUpTo, ids } = workspace(t);
  saveUpTo(0, 20);
  const before = readFileSync(file);
  const oldest = ids()[19];
  const bytes = readFileSync(path.join(backups, `${oldest}.json`));
  const previous = repository.restoreBackup(oldest);
  assert.deepEqual(readFileSync(file), bytes);
  assert.deepEqual(repository.load(), withBalance(0));
  assert.equal(ids().length, 20);
  assert.equal(ids()[0], previous);
  assert.ok(!ids().includes(oldest));
  repository.restoreBackup(previous!);
  assert.deepEqual(readFileSync(file), before);
});

test('AC-2: when the data cannot be written, the new backup is removed', t => {
  const { file, repository, saveUpTo, ids } = workspace(t);
  saveUpTo(0, 1);
  const [before, text] = [ids(), readFileSync(file, 'utf8')];
  // Geçici dosyanın yerinde klasör varken veri yazılamaz.
  mkdirSync(`${file}.${process.pid}.tmp`);
  assert.throws(() => repository.save(withBalance(9)));
  assert.deepEqual(ids(), before);
  assert.equal(readFileSync(file, 'utf8'), text);
});

test('an old backup that cannot be removed fails neither the save nor the removal of the others', t => {
  const { backups, repository, saveUpTo, ids } = workspace(t);
  saveUpTo(0, 1);
  mkdirSync(path.join(backups, '20000101T000000000Z.json'));
  saveUpTo(2, 21);
  assert.deepEqual(repository.load(), withBalance(21));
  assert.equal(ids().length, 21);
  assert.equal(ids()[20], '20000101T000000000Z');
});

test('AC-7: a backup that cannot be read is not called broken, and nothing changes', t => {
  const { file, backups, repository, saveUpTo, ids } = workspace(t);
  saveUpTo(0, 1);
  // Yedeğin yerinde klasör varken dosya okunamaz; kilitli dosya da aynı yoldan hata verir.
  mkdirSync(path.join(backups, '20000101T000000000Z.json'));
  const [before, text] = [ids(), readFileSync(file, 'utf8')];
  assert.throws(() => repository.restoreBackup('20000101T000000000Z'), {
    message: /^Yedek okunamadı, geri yüklenmedi: 20000101T000000000Z \(.+\)$/
  });
  assert.deepEqual(ids(), before);
  assert.equal(readFileSync(file, 'utf8'), text);
});

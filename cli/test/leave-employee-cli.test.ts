// Her komut kendi sürecinde çalışır; veri aralarında dosyayla taşınır.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const CLI = path.resolve(import.meta.dirname, '..', 'src', 'leave-cli.ts');
const TSX = import.meta.resolve('tsx');

function workspace(t: TestContext) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-employee-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  const leave = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env: { ...process.env, LEAVE_DATA_FILE: file }, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr };
  };
  const add = (id: string, balance = '5') =>
    leave('employee', 'add', '--id', id, '--name', 'Ayşe Demir', '--email', 'ayse@example.com', '--balance', balance, '--manager', 'mgr-7');
  const request = (id: string) =>
    leave('request', 'create', '--employee', id, '--start', '2026-06-01', '--end', '2026-06-02', '--type', 'Diğer');
  return { file, leave, add, request };
}

test('AC-1: an added employee requests leave, the manager approves, the balance drops', t => {
  const { leave, add, request } = workspace(t);
  const added = add('emp-2');
  assert.equal(added.code, 0, added.err);
  assert.equal(added.out, 'Çalışan eklendi.\nemp-2 | Ayşe Demir | 5 gün | yönetici: mgr-7');
  const id = /leave-[0-9a-f-]{36}/.exec(request('emp-2').out)?.[0] ?? assert.fail('talep kimliği yok');
  const approved = leave('request', 'approve', id, '--manager', 'mgr-7');
  assert.equal(approved.code, 0, approved.err);
  assert.equal(leave('balance', '--employee', 'emp-2').out, 'Ayşe Demir: 3 gün');
});

test('AC-2, AC-6, AC-7: a second add keeps the first, a repeated id changes nothing, list shows everyone', t => {
  const { file, leave, add } = workspace(t);
  add('emp-2');
  add('emp-3', '0');
  const before = readFileSync(file, 'utf8');
  const again = add('emp-2', '30');
  assert.equal(again.code, 1);
  assert.match(again.err, /Hata: Bu kimlik zaten kayıtlı: emp-2/);
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.deepEqual(leave('employee', 'list').out.split('\n'), [
    'emp-2 | Ayşe Demir | 5 gün | yönetici: mgr-7',
    'emp-3 | Ayşe Demir | 0 gün | yönetici: mgr-7'
  ]);
});

test('AC-3, AC-5: bad balances and missing options are explained and create no file', t => {
  const { file, leave, add } = workspace(t);
  for (const balance of ['-5', '1.5', 'abc', '1e2']) {
    const r = add('emp-2', balance);
    assert.equal(r.code, 1);
    assert.match(r.err, /Geçersiz bakiye/);
  }
  const r = leave('employee', 'add', '--id', 'emp-2', '--balance=-5');
  assert.equal(r.code, 1);
  assert.match(r.err, /Eksik seçenek: --name, --email, --manager/);
  assert.equal(existsSync(file), false);
});

test('AC-7: adding after the sample employee was used keeps the employee and the request', t => {
  const { leave, add, request } = workspace(t);
  request('emp-1');
  add('emp-2');
  assert.match(leave('employee', 'list').out, /^emp-1 .*\nemp-2 /);
  assert.match(leave('request', 'list', '--manager', 'mgr-1').out, /emp-1/);
});

test('AC-8: without data the sample employee is listed and nothing is written', t => {
  const { file, leave } = workspace(t);
  assert.equal(leave('employee', 'list').out, 'emp-1 | Ahmet Yılmaz | 15 gün | yönetici: mgr-1');
  assert.equal(existsSync(file), false);
});

test('a stored employee without a manager is still listed, one without a name is a corrupt file', t => {
  const { file, leave } = workspace(t);
  writeFileSync(file, '{"employees":[{"id":"emp-5","name":"Eski","leaveBalance":3}],"requests":[]}');
  assert.equal(leave('employee', 'list').out, 'emp-5 | Eski | 3 gün | yönetici: —');
  writeFileSync(file, '{"employees":[{"id":"emp-5","leaveBalance":3}],"requests":[]}');
  assert.match(leave('employee', 'list').err, /Veri dosyası bozuk/);
  writeFileSync(file, '{"employees":[{"id":"emp-5","name":"Eski","leaveBalance":3,"managerId":5}],"requests":[]}');
  assert.match(leave('employee', 'list').err, /Veri dosyası bozuk/);
});

test('only a real option takes a negative value; a stray one is refused, not dropped', t => {
  const { file, leave } = workspace(t);
  const stray = leave('employee', 'add', '--id', '-5id', '-6', '--name', 'A', '--email', 'a@example.com', '--balance', '1', '--manager', 'mgr-1');
  assert.equal(stray.code, 1);
  assert.match(stray.err, /Geçersiz seçenek/);
  const glued = leave('request', 'reject', 'x', '--manager', 'mgr-1', '--reason', 'xxreason', '-5');
  assert.equal(glued.code, 1);
  assert.match(glued.err, /Geçersiz seçenek/);
  assert.equal(existsSync(file), false);
});

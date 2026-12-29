// Her komut kendi sürecinde çalışır; veri aralarında dosyayla taşınır.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const CLI = path.resolve(import.meta.dirname, '..', 'src', 'leave-cli.ts');
const TSX = import.meta.resolve('tsx');
const REQUEST_ID = 'leave-00000000-0000-4000-8000-000000000001';
// 0003 sürümünün yazdığı biçim: bakiye geçmişi yok, eski çalışanın yöneticisi yok.
const PREVIOUS = {
  employees: [
    { id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' },
    { id: 'eski', name: 'Eski', email: 'eski@example.com', leaveBalance: 3 }
  ],
  requests: [{
    id: REQUEST_ID, employeeId: 'ayse', startDate: '2026-06-01', endDate: '2026-06-02', type: 'Diğer',
    status: 'Beklemede', createdAt: '2026-05-01T00:00:00.000Z', managerId: 'mgr-1'
  }]
};

function workspace(t: TestContext) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-update-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  writeFileSync(file, JSON.stringify(PREVIOUS));
  const leave = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env: { ...process.env, LEAVE_DATA_FILE: file }, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr };
  };
  return { file, leave };
}

test('AC-3, AC-5: a balance update shows in balance and history', t => {
  const { leave } = workspace(t);
  assert.equal(leave('employee', 'history', '--id', 'ayse').out, 'Bakiye değişikliği bulunamadı.');
  const r = leave('employee', 'update', '--id', 'ayse', '--balance', '20', '--reason', 'Yıllık hak');
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, 'Çalışan güncellendi.\nayse | Ayşe | 20 gün | yönetici: mgr-1');
  assert.equal(leave('balance', '--employee', 'ayse').out, 'Ayşe: 20 gün');
  assert.match(leave('employee', 'history', '--id', 'ayse').out, /^\d{4}-\d\d-\d\dT[\d:.]+Z \| 10 → 20 gün \| Yıllık hak$/);
  const missing = leave('employee', 'history', '--id', 'yok');
  assert.equal(missing.code, 1);
  assert.match(missing.err, /Çalışan bulunamadı: yok/);
});

test('AC-2, AC-4: a refused update is explained and leaves the file untouched', t => {
  const { file, leave } = workspace(t);
  const before = readFileSync(file, 'utf8');
  for (const [args, message] of [
    [['--id', 'ayse'], /en az bir alan/],
    [['--id', 'yok', '--name', 'A'], /Çalışan bulunamadı/],
    [['--id', 'ayse', '--name', 'Yeni', '--email', 'x'], /Geçersiz e-posta/],
    [['--id', 'ayse', '--name', ''], /Geçersiz ad/],
    [['--id', 'ayse', '--name', 'Yeni', '--balance', '-5', '--reason', 'x'], /Geçersiz bakiye/],
    [['--id', 'ayse', '--balance', '1e2', '--reason', 'x'], /Geçersiz bakiye/],
    [['--id', 'ayse', '--balance', '12'], /neden verin/],
    [['--id', 'ayse', '--name', 'Yeni', '--reason', 'x'], /Neden yalnız/]
  ] as const) {
    const r = leave('employee', 'update', ...args);
    assert.equal(r.code, 1);
    assert.match(r.err, message);
    assert.equal(readFileSync(file, 'utf8'), before);
  }
});

test('AC-6, AC-8: data written by the previous version is kept, a new manager takes over the pending request', t => {
  const { file, leave } = workspace(t);
  const r = leave('employee', 'update', '--id', 'ayse', '--manager', 'mgr-2');
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /1 bekleyen talep yeni yöneticiye geçti/);
  const expected = structuredClone(PREVIOUS);
  expected.employees[0].managerId = 'mgr-2';
  expected.requests[0].managerId = 'mgr-2';
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), expected);
  assert.match(leave('request', 'approve', REQUEST_ID, '--manager', 'mgr-1').err, /Yetkisiz/);
  assert.equal(leave('request', 'approve', REQUEST_ID, '--manager', 'mgr-2').code, 0);
  assert.equal(leave('employee', 'update', '--id', 'eski', '--name', 'Eski Ad').out, 'Çalışan güncellendi.\neski | Eski Ad | 3 gün | yönetici: —');
});

test('a balance that is not finite is a corrupt file, never overwritten', t => {
  const { file, leave } = workspace(t);
  const change = { employeeId: 'ayse', previousBalance: 77, newBalance: 88, reason: 'x', changedAt: '2026-05-01T00:00:00.000Z' };
  const valid = JSON.stringify({ ...PREVIOUS, balanceChanges: [change] });
  for (const value of ['"leaveBalance":10', '"previousBalance":77', '"newBalance":88']) {
    const text = valid.replace(value, value.replace(/\d+$/, '1e999'));
    assert.notEqual(text, valid);
    writeFileSync(file, text);
    const r = leave('employee', 'update', '--id', 'ayse', '--balance', '20', '--reason', 'Düzeltme');
    assert.equal(r.code, 1);
    assert.match(r.err, /Veri dosyası bozuk/);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

test('a corrupt balance history is reported and never overwritten', t => {
  const { file, leave } = workspace(t);
  const good = { employeeId: 'ayse', previousBalance: 1, newBalance: 2, reason: 'x', changedAt: '2026-05-01T00:00:00.000Z' };
  for (const balanceChanges of [{}, [{ ...good, employeeId: 1 }], [{ ...good, newBalance: -1 }], [{ ...good, reason: null }], [{ ...good, changedAt: 'dün' }]]) {
    const text = JSON.stringify({ ...PREVIOUS, balanceChanges });
    writeFileSync(file, text);
    const r = leave('employee', 'update', '--id', 'ayse', '--name', 'Yeni');
    assert.match(r.err, /Veri dosyası bozuk/);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

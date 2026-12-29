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
const employee = { name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' };
const request = { employeeId: 'ayse', type: 'Diğer', createdAt: '2026-05-01T00:00:00.000Z', managerId: 'mgr-1' };
// 0006 sürümünün yazdığı biçim: onaylı talepte düşülen gün yok, tatil listesi yok.
const PREVIOUS = {
  employees: [{ id: 'ayse', ...employee }, { id: 'can', ...employee, name: 'Can', leaveBalance: 3, managerId: 'mgr-2' }],
  requests: [
    { id: 'r1', ...request, startDate: '2026-06-05', endDate: '2026-06-08', status: 'Tamamlandı', updatedAt: '2026-05-02T00:00:00.000Z' },
    { id: 'r2', ...request, startDate: '2026-06-12', endDate: '2026-06-15', status: 'Beklemede' }
  ]
};
const RANGE = ['--start', '2026-06-01', '--end', '2026-06-30'];

function workspace(t: TestContext, data?: object) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-report-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  if (data) writeFileSync(file, JSON.stringify(data));
  const leave = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env: { ...process.env, LEAVE_DATA_FILE: file }, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr };
  };
  return { file, leave };
}

test('AC-3, AC-4, AC-5, AC-7: both reports read an earlier file and leave it untouched', t => {
  const { file, leave } = workspace(t, PREVIOUS);
  const text = readFileSync(file, 'utf8');
  const absence = 'ayse | Ayşe | 2026-06-05 – 2026-06-08 (4 gün) | Diğer';
  assert.equal(leave('report', 'absences', ...RANGE).out, absence);
  assert.equal(leave('report', 'absences', ...RANGE, '--manager', 'mgr-1').out, absence);
  assert.match(leave('request', 'history', '--employee', 'ayse').out, /^r1 .*\(4 gün\)/);
  assert.equal(leave('report', 'balances').out, 'ayse | Ayşe | 10 gün | bekleyen: 2 gün\ncan | Can | 3 gün | bekleyen: 0 gün');
  assert.equal(leave('report', 'balances', '--manager', 'mgr-2').out, 'can | Can | 3 gün | bekleyen: 0 gün');
  assert.equal(readFileSync(file, 'utf8'), text);
});

test('AC-6: empty results are explained and are not errors', t => {
  const { leave } = workspace(t, PREVIOUS);
  const cases: [string[], string][] = [
    [['absences', '--start', '2026-07-01', '--end', '2026-07-31'], 'Bu aralıkta onaylanmış izin bulunamadı.'],
    [['absences', ...RANGE, '--manager', 'mgr-2'], 'Bu aralıkta onaylanmış izin bulunamadı.'],
    [['absences', ...RANGE, '--manager', 'yok'], 'Bu yöneticiye bağlı çalışan bulunamadı.'],
    [['absences', ...RANGE, '--manager', ''], 'Bu yöneticiye bağlı çalışan bulunamadı.'],
    [['balances', '--manager', 'yok'], 'Bu yöneticiye bağlı çalışan bulunamadı.']
  ];
  for (const [args, message] of cases) {
    const r = leave('report', ...args);
    assert.deepEqual([r.code, r.out], [0, message], args.join(' '));
  }
  const empty = workspace(t, { employees: [], requests: [] });
  assert.equal(empty.leave('report', 'balances').out, 'Kayıtlı çalışan bulunamadı.');
  assert.equal(empty.leave('report', 'absences', ...RANGE).out, 'Kayıtlı çalışan bulunamadı.');
});

test('AC-6: invalid input is explained and exits 1', t => {
  const { leave } = workspace(t, PREVIOUS);
  const cases: [string[], RegExp][] = [
    [['absences', '--start', '2026-02-30', '--end', '2026-06-30'], /Geçersiz tarih: 2026-02-30/],
    [['absences', '--start', '2026-06-30', '--end', '2026-06-01'], /önce olamaz/],
    [['absences', '--start', '2026-06-01'], /Eksik seçenek: --end/],
    [['absences'], /Eksik seçenek: --start, --end/]
  ];
  for (const [args, message] of cases) {
    const r = leave('report', ...args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, message);
  }
});

test('AC-7: reports without data create no file', t => {
  const { file, leave } = workspace(t);
  assert.equal(leave('report', 'balances').code, 0);
  assert.equal(leave('report', 'absences', ...RANGE).code, 0);
  assert.equal(existsSync(file), false);
});

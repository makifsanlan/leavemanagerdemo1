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
const employee = { name: 'Ad', email: 'ad@example.com', leaveBalance: 10, managerId: 'mgr-1' };
const request = { employeeId: 'ayse', type: 'Diğer', createdAt: '2026-05-01T00:00:00.000Z', managerId: 'mgr-1' };
// 0005 sürümünün yazdığı biçim; balanceChanges daha eski dosyalarda yoktur.
const OLDER = {
  employees: [{ id: 'ayse', ...employee }, { id: 'can', ...employee }],
  requests: [
    { id: 'r1', ...request, startDate: '2026-06-01', endDate: '2026-06-02', status: 'Beklemede' },
    { id: 'r2', ...request, startDate: '2026-06-03', endDate: '2026-06-03', status: 'Reddedildi', updatedAt: '2026-05-02T00:00:00.000Z', rejectionReason: 'Yoğun dönem' },
    { id: 'r3', ...request, startDate: '2026-06-04', endDate: '2026-06-04', status: 'Tamamlandı', updatedAt: '2026-05-02T00:00:00.000Z' }
  ]
};
const PREVIOUS = {
  ...OLDER,
  balanceChanges: [{ employeeId: 'ayse', previousBalance: 5, newBalance: 11, reason: 'Yıllık hak', changedAt: '2026-05-01T00:00:00.000Z' }]
};

function workspace(t: TestContext, data: object = PREVIOUS) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-cancel-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  writeFileSync(file, JSON.stringify(data));
  const leave = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env: { ...process.env, LEAVE_DATA_FILE: file }, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr };
  };
  return { file, leave };
}

for (const [name, data] of Object.entries({ PREVIOUS, OLDER })) {
  test(`AC-1, AC-8: cancelling in a file of an earlier version changes nothing else (${name})`, t => {
    const { file, leave } = workspace(t, data);
    const r = leave('request', 'cancel', 'r1', '--employee', 'ayse');
    assert.equal(r.code, 0, r.err);
    assert.equal(r.out, 'İzin talebi iptal edildi.\nr1 | ayse | 2026-06-01 – 2026-06-02 (2 gün) | Diğer | İptal Edildi');
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    const { updatedAt } = saved.requests[0];
    assert.equal(new Date(updatedAt).toISOString(), updatedAt);
    const [first, ...rest] = data.requests;
    assert.deepEqual(saved, { ...data, requests: [{ ...first, status: 'İptal Edildi', updatedAt }, ...rest] });
  });
}

test('AC-2, AC-3: a refused cancellation is explained and leaves the file untouched', t => {
  const { file, leave } = workspace(t);
  const text = readFileSync(file, 'utf8');
  const cases: [string[], RegExp][] = [
    [['r1', '--employee', 'can'], /Yetkisiz işlem: can bu talebin sahibi değil/],
    [['r1', '--employee', 'mgr-1'], /Yetkisiz işlem: mgr-1 bu talebin sahibi değil/],
    [['r2', '--employee', 'ayse'], /iptal edilebilir\. Mevcut durum: Reddedildi/],
    [['r3', '--employee', 'ayse'], /iptal edilebilir\. Mevcut durum: Tamamlandı/],
    [['yok', '--employee', 'ayse'], /İzin talebi bulunamadı: yok/],
    [['r1'], /Eksik seçenek: --employee/],
    [['--employee', 'ayse'], /Tek bir talep kimliği verin/]
  ];
  for (const [args, message] of cases) {
    const r = leave('request', 'cancel', ...args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, message);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

test('AC-5, AC-7: a cancelled request leaves the manager list and stays in history', t => {
  const { leave } = workspace(t);
  assert.equal(leave('request', 'cancel', 'r1', '--employee', 'ayse').code, 0);
  assert.equal(leave('request', 'list', '--manager', 'mgr-1').out, 'Bekleyen izin talebi bulunamadı.');
  assert.match(leave('request', 'approve', 'r1', '--manager', 'mgr-1').err, /Mevcut durum: İptal Edildi/);
  assert.equal(leave('request', 'history', '--employee', 'ayse').out, [
    'r1 | ayse | 2026-06-01 – 2026-06-02 (2 gün) | Diğer | İptal Edildi',
    'r2 | ayse | 2026-06-03 – 2026-06-03 (1 gün) | Diğer | Reddedildi',
    'r3 | ayse | 2026-06-04 – 2026-06-04 (1 gün) | Diğer | Tamamlandı'
  ].join('\n'));
  const empty = leave('request', 'history', '--employee', 'can');
  assert.deepEqual([empty.code, empty.out], [0, 'İzin talebi bulunamadı.']);
  const missing = leave('request', 'history', '--employee', 'yok');
  assert.equal(missing.code, 1);
  assert.match(missing.err, /Çalışan bulunamadı: yok/);
});

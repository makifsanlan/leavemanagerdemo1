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
const request = { employeeId: 'ayse', type: 'Diğer', createdAt: '2026-05-01T00:00:00.000Z', managerId: 'mgr-1' };
const updatedAt = '2026-05-02T00:00:00.000Z';
// 0008 sürümünün yazdığı biçim; "eski" 0007'den önce onaylandığı için düşülen gün taşımaz.
const PREVIOUS = {
  employees: [{ id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' }],
  requests: [
    { id: 'eski', ...request, startDate: '2026-06-05', endDate: '2026-06-08', status: 'Tamamlandı', updatedAt },
    { id: 'yeni', ...request, startDate: '2026-06-12', endDate: '2026-06-15', status: 'Tamamlandı', updatedAt, days: 2 },
    { id: 'bekleyen', ...request, startDate: '2026-06-17', endDate: '2026-06-17', status: 'Beklemede' },
    { id: 'iptal', ...request, startDate: '2026-06-18', endDate: '2026-06-18', status: 'İptal Edildi', updatedAt },
    { id: 'ret', ...request, startDate: '2026-06-19', endDate: '2026-06-19', status: 'Reddedildi', updatedAt, rejectionReason: 'Yoğun dönem' }
  ],
  balanceChanges: [{ employeeId: 'ayse', previousBalance: 5, newBalance: 16, reason: 'Yıllık hak', changedAt: '2026-05-01T00:00:00.000Z' }],
  holidays: [{ date: '2026-05-27', name: 'Kurban Bayramı' }]
};

function workspace(t: TestContext, data: object = PREVIOUS) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-revoke-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  writeFileSync(file, JSON.stringify(data));
  const leave = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env: { ...process.env, LEAVE_DATA_FILE: file }, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr };
  };
  return { file, leave };
}

test('AC-1, AC-7, AC-8: revoking shows the refund, history keeps days and reason', t => {
  const { file, leave } = workspace(t);
  const old = 'eski | ayse | 2026-06-05 – 2026-06-08 (4 gün) | Diğer | İptal Edildi | neden: İzne çıkmadı';
  const recent = 'yeni | ayse | 2026-06-12 – 2026-06-15 (2 gün) | Diğer | İptal Edildi | neden: Proje ertelendi';
  const first = leave('request', 'revoke', 'eski', '--manager', 'mgr-1', '--reason', 'İzne çıkmadı');
  assert.equal(first.out, `Onaylanmış izin iptal edildi, 4 gün iade edildi.\n${old}\nYeni bakiye: 14 gün`, first.err);
  assert.equal(leave('request', 'revoke', 'yeni', '--manager', 'mgr-1', '--reason', 'Proje ertelendi').out,
    `Onaylanmış izin iptal edildi, 2 gün iade edildi.\n${recent}\nYeni bakiye: 16 gün`);

  const saved = JSON.parse(readFileSync(file, 'utf8'));
  for (const r of saved.requests.slice(0, 2)) assert.ok(r.updatedAt > updatedAt, 'iptal zamanı onay zamanının yerine geçmeli');
  const [a, b, ...rest] = PREVIOUS.requests;
  assert.deepEqual(saved, {
    ...PREVIOUS,
    employees: [{ ...PREVIOUS.employees[0], leaveBalance: 16 }],
    requests: [
      { ...a, status: 'İptal Edildi', days: 4, cancellationReason: 'İzne çıkmadı', updatedAt: saved.requests[0].updatedAt },
      { ...b, status: 'İptal Edildi', cancellationReason: 'Proje ertelendi', updatedAt: saved.requests[1].updatedAt },
      ...rest
    ]
  });

  assert.equal(leave('holiday', 'add', '--date', '2026-06-12', '--name', 'Ek tatil').code, 0);
  assert.equal(leave('request', 'history', '--employee', 'ayse').out, [
    old, recent,
    'bekleyen | ayse | 2026-06-17 – 2026-06-17 (1 gün) | Diğer | Beklemede',
    'iptal | ayse | 2026-06-18 – 2026-06-18 (1 gün) | Diğer | İptal Edildi',
    'ret | ayse | 2026-06-19 – 2026-06-19 (1 gün) | Diğer | Reddedildi'
  ].join('\n'));
  assert.equal(leave('balance', '--employee', 'ayse').out, 'Ayşe: 16 gün');
});

test('AC-3, AC-4: a refused revocation is explained and leaves the file untouched', t => {
  const { file, leave } = workspace(t);
  const text = readFileSync(file, 'utf8');
  const by = (manager: string, reason = 'x') => ['--manager', manager, '--reason', reason];
  const cases: [string[], RegExp][] = [
    [['yeni', ...by('mgr-2')], /^Hata: Yetkisiz işlem: mgr-2 bu talebin yöneticisi değil\.\s*$/],
    [['yeni', ...by('ayse')], /^Hata: Yetkisiz işlem: ayse bu talebin yöneticisi değil\.\s*$/],
    [['bekleyen', ...by('mgr-1')], /Mevcut durum: Beklemede/],
    [['iptal', ...by('mgr-1')], /Mevcut durum: İptal Edildi/],
    [['ret', ...by('mgr-1')], /Mevcut durum: Reddedildi/],
    [['yok', ...by('mgr-1')], /İzin talebi bulunamadı: yok/],
    [['yeni', '--manager', 'mgr-1'], /Eksik seçenek: --reason/],
    [['yeni', ...by('mgr-1', ' ')], /Eksik seçenek: --reason/],
    [['yeni', ...by('mgr-1', 'iki\nsatır')], /Geçersiz neden/],
    [by('mgr-1'), /Tek bir talep kimliği verin/]
  ];
  for (const [args, message] of cases) {
    const r = leave('request', 'revoke', ...args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, message);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

test('AC-8: a corrupt reason or day count refuses the file', t => {
  const [, approved, pending] = PREVIOUS.requests;
  const revoked = { ...approved, status: 'İptal Edildi', cancellationReason: 'x' };
  const { file, leave } = workspace(t);
  const corrupt = [
    { ...revoked, cancellationReason: undefined }, { ...revoked, days: undefined },
    ...[' ', 'x\n', 'iki\nsatır', 5, null].map(cancellationReason => ({ ...revoked, cancellationReason })),
    ...[0, 1.5, 5, '2'].map(days => ({ ...revoked, days })),
    { ...approved, cancellationReason: 'x' }, { ...pending, cancellationReason: 'x' }, { ...pending, days: 1, cancellationReason: 'x' }
  ];
  for (const broken of corrupt) {
    const text = JSON.stringify({ ...PREVIOUS, requests: [broken] });
    writeFileSync(file, text);
    const r = leave('employee', 'update', '--id', 'ayse', '--name', 'Yeni');
    assert.equal(r.code, 1, text);
    assert.match(r.err, /Veri dosyası bozuk/);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
  writeFileSync(file, JSON.stringify({ ...PREVIOUS, requests: [revoked] }));
  assert.equal(leave('employee', 'update', '--id', 'ayse', '--name', 'Yeni').code, 0);
});

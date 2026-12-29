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
const request = { employeeId: 'ayse', type: 'Diğer', createdAt: '2026-05-01T00:00:00.000Z', managerId: 'mgr-1' };
// 0006 sürümünün yazdığı biçim: tatil listesi ve düşülen gün yok. İki talep de cuma–pazartesi.
const PREVIOUS = {
  employees: [{ id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' }],
  requests: [
    { id: 'eski', ...request, startDate: '2026-06-05', endDate: '2026-06-08', status: 'Tamamlandı', updatedAt: '2026-05-02T00:00:00.000Z' },
    { id: 'yeni', ...request, startDate: '2026-06-12', endDate: '2026-06-15', status: 'Beklemede' }
  ],
  balanceChanges: [{ employeeId: 'ayse', previousBalance: 5, newBalance: 14, reason: 'Yıllık hak', changedAt: '2026-05-01T00:00:00.000Z' }]
};

function workspace(t: TestContext, data?: object) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-holiday-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  if (data) writeFileSync(file, JSON.stringify(data));
  // UTC'nin gerisindeki saat dilimi, haftanın gününün yerel saatle hesaplanmasını yakalar.
  const env = { ...process.env, LEAVE_DATA_FILE: file, TZ: 'America/New_York' };
  const leave = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr };
  };
  return { file, leave };
}

test('AC-1, AC-7, AC-8: an earlier file keeps its approved days, a pending request is approved in working days', t => {
  const { file, leave } = workspace(t, PREVIOUS);
  const old = 'eski | ayse | 2026-06-05 – 2026-06-08 (4 gün) | Diğer | Tamamlandı';
  const line = (status: string) => `yeni | ayse | 2026-06-12 – 2026-06-15 (2 gün) | Diğer | ${status}`;
  assert.equal(leave('request', 'history', '--employee', 'ayse').out, `${old}\n${line('Beklemede')}`);
  assert.equal(leave('request', 'list', '--manager', 'mgr-1').out, line('Beklemede'));
  assert.equal(leave('request', 'approve', 'yeni', '--manager', 'mgr-1').out, `İzin talebi onaylandı.\n${line('Tamamlandı')}`);
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  const [first, second] = PREVIOUS.requests;
  assert.deepEqual(saved, {
    ...PREVIOUS,
    employees: [{ ...PREVIOUS.employees[0], leaveBalance: 8 }],
    requests: [first, { ...second, status: 'Tamamlandı', days: 2, updatedAt: saved.requests[1].updatedAt }]
  });
  // Onaydan sonra eklenen tatil iki onaylı talebi de değiştirmez.
  assert.equal(leave('holiday', 'add', '--date', '2026-06-12', '--name', 'Ek tatil').code, 0);
  assert.equal(leave('request', 'history', '--employee', 'ayse').out, `${old}\n${line('Tamamlandı')}`);
});

test('AC-7: create, reject and cancel show working days', t => {
  const { leave } = workspace(t, PREVIOUS);
  const create = (start: string, end: string) => {
    const r = leave('request', 'create', '--employee', 'ayse', '--start', start, '--end', end, '--type', 'Diğer');
    assert.match(r.out, /\(2 gün\)/, r.err);
    return /leave-[0-9a-f-]{36}/.exec(r.out)![0];
  };
  assert.match(leave('request', 'reject', create('2026-07-03', '2026-07-06'), '--manager', 'mgr-1').out, /\(2 gün\).*Reddedildi/);
  assert.match(leave('request', 'cancel', create('2026-07-10', '2026-07-13'), '--employee', 'ayse').out, /\(2 gün\).*İptal Edildi/);
});

test('AC-5: holidays are added, listed and removed', t => {
  const { leave } = workspace(t, PREVIOUS);
  assert.equal(leave('holiday', 'add', '--date', '2026-05-27', '--name', 'Kurban Bayramı').out, 'Tatil eklendi.\n2026-05-27 | Kurban Bayramı');
  const list = leave('holiday', 'list', '--year', '2026').out.split('\n');
  assert.equal(list.length, 8);
  assert.equal(list[0], '2026-01-01 | Yılbaşı');
  assert.equal(list[4], '2026-05-27 | Kurban Bayramı');
  assert.equal(leave('holiday', 'remove', '--date', '2026-05-27').out, 'Tatil silindi.\n2026-05-27 | Kurban Bayramı');
  assert.equal(leave('holiday', 'list', '--year', '2026').out.split('\n').length, 7);
});

test('AC-3, AC-5: refused commands are explained and leave the file untouched', t => {
  const { file, leave } = workspace(t, { ...PREVIOUS, holidays: [{ date: '2026-05-27', name: 'Kurban Bayramı' }] });
  const text = readFileSync(file, 'utf8');
  const cases: [string[], RegExp][] = [
    [['holiday', 'add', '--date', '2026-02-30', '--name', 'Ad'], /Geçersiz tarih: 2026-02-30/],
    [['holiday', 'add', '--date', '2026-06-03', '--name', 'iki\nsatır'], /Geçersiz tatil adı/],
    [['holiday', 'add', '--date', '2026-06-03'], /Eksik seçenek: --name/],
    [['holiday', 'add', '--date', '2026-05-27', '--name', 'Ad'], /zaten tatil: 2026-05-27 \(Kurban Bayramı\)/],
    [['holiday', 'add', '--date', '2026-10-29', '--name', 'Ad'], /zaten tatil: 2026-10-29 \(Cumhuriyet Bayramı\)/],
    [['holiday', 'remove', '--date', '2026-10-29'], /Sabit tatil silinemez/],
    [['holiday', 'remove', '--date', '2026-06-03'], /Tatil bulunamadı: 2026-06-03/],
    [['holiday', 'list', '--year', '26'], /Geçersiz yıl: 26/],
    [['request', 'create', '--employee', 'ayse', '--start', '2026-06-20', '--end', '2026-06-21', '--type', 'Diğer'], /iş günü yok: 2026-06-20 – 2026-06-21/]
  ];
  for (const [args, message] of cases) {
    const r = leave(...args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, message);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

test('AC-8: a corrupt holiday list or day count refuses the file', t => {
  const holiday = { date: '2026-05-27', name: 'Ad' };
  const [approved, pending] = PREVIOUS.requests;
  const withDays = (days: unknown) => ({ ...PREVIOUS, requests: [{ ...approved, days }, pending] });
  const { file, leave } = workspace(t);
  const corrupt = [
    ...[{}, [null], [{ date: '2026-05-27' }], [{ ...holiday, date: '2026-02-30' }], [{ ...holiday, name: ' ' }], [holiday, holiday]].map(holidays => ({ ...PREVIOUS, holidays })),
    ...[0, 1.5, 5, '2', null].map(withDays),
    { ...PREVIOUS, requests: [approved, { ...pending, days: 2 }] }
  ];
  for (const data of corrupt) {
    const text = JSON.stringify(data);
    writeFileSync(file, text);
    const r = leave('holiday', 'add', '--date', '2026-06-03', '--name', 'Ad');
    assert.equal(r.code, 1, text);
    assert.match(r.err, /Veri dosyası bozuk/);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
  writeFileSync(file, JSON.stringify(withDays(4)));
  assert.equal(leave('holiday', 'list', '--year', '2026').code, 0);
});

test('without data, reading or a refused holiday command creates no file', t => {
  const { file, leave } = workspace(t);
  assert.equal(leave('holiday', 'list', '--year', '2026').code, 0);
  assert.equal(leave('holiday', 'remove', '--date', '2026-06-03').code, 1);
  assert.equal(leave('holiday', 'add', '--date', '2026-10-29', '--name', 'Ad').code, 1);
  assert.equal(existsSync(file), false);
  assert.equal(leave('holiday', 'add', '--date', '2026-06-03', '--name', 'Ad').code, 0);
  assert.equal(leave('employee', 'list').out, 'Kayıtlı çalışan bulunamadı.');
});

test('PB-2 (spec 0008): list and history count an added holiday in a pending request', t => {
  const { leave } = workspace(t, PREVIOUS);
  const line = (days: number) => `yeni | ayse | 2026-06-12 – 2026-06-15 (${days} gün) | Diğer | Beklemede`;
  const assertDays = (days: number) => {
    assert.equal(leave('request', 'list', '--manager', 'mgr-1').out, line(days));
    assert.equal(leave('request', 'history', '--employee', 'ayse').out.split('\n')[1], line(days));
  };
  assertDays(2);
  assert.equal(leave('holiday', 'add', '--date', '2026-06-12', '--name', 'Ek tatil').code, 0);
  assertDays(1);
});

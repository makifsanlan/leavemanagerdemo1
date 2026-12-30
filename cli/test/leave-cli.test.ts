// Her komut kendi sürecinde çalışır; veri aralarında dosyayla taşınır.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const CLI = path.resolve(import.meta.dirname, '..', 'src', 'leave-cli.ts');
const TSX = import.meta.resolve('tsx');

function workspace(t: TestContext) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.LEAVE_DATA_FILE;
  const leave = (args: string[], extra: NodeJS.ProcessEnv = {}) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env: { ...env, ...extra }, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const create = (start: string, end: string) =>
    leave(['request', 'create', '--employee', 'emp-1', '--start', start, '--end', end, '--type', 'Yıllık İzin']);
  return { dir, leave, create };
}

const idIn = (text: string): string => /leave-[0-9a-f-]{36}/.exec(text)?.[0] ?? assert.fail(`talep kimliği yok: ${text}`);

test('AC-1, AC-3, AC-4: create, list, approve and balance across processes', t => {
  const { dir, leave, create } = workspace(t);
  const created = create('2026-06-01', '2026-06-03');
  assert.equal(created.code, 0, created.err);
  assert.match(created.out, /oluşturuldu[\s\S]*Beklemede/);
  const id = idIn(created.out);

  assert.equal(idIn(leave(['request', 'list', '--manager', 'mgr-1']).out), id);

  const denied = leave(['request', 'approve', id, '--manager', 'mgr-2']);
  assert.equal(denied.code, 1);
  assert.match(denied.err, /Yetkisiz/);

  const approved = leave(['request', 'approve', id, '--manager', 'mgr-1']);
  assert.equal(approved.code, 0, approved.err);
  assert.match(approved.out, /onaylandı[\s\S]*Tamamlandı/);
  assert.match(leave(['balance', '--employee', 'emp-1']).out, /: 12 gün/);
  assert.match(leave(['request', 'list', '--manager', 'mgr-1']).out, /Bekleyen izin talebi bulunamadı/);
  assert.deepEqual(readdirSync(path.join(dir, '.leave')), ['data.json', 'data.json.backups']);
});

test('AC-2: insufficient balance prints an error, exits 1 and stores nothing', t => {
  const { dir, create } = workspace(t);
  const r = create('2026-06-01', '2026-06-26');
  assert.equal(r.code, 1);
  assert.match(r.err, /Yetersiz bakiye/);
  assert.equal(existsSync(path.join(dir, '.leave')), false);
});

test('AC-6: the same request entered twice is refused the second time', t => {
  const { leave, create } = workspace(t);
  const id = idIn(create('2026-06-01', '2026-06-03').out);
  const again = create('2026-06-01', '2026-06-03');
  assert.equal(again.code, 1);
  assert.match(again.err, /başka bir izin talebi var/);
  assert.equal(leave(['request', 'list', '--manager', 'mgr-1']).out.trim().split('\n').length, 1);
  assert.equal(idIn(again.err), id);
});

test('AC-5: reject stores the status and the reason', t => {
  const { dir, leave, create } = workspace(t);
  const id = idIn(create('2026-06-01', '2026-06-03').out);
  const r = leave(['request', 'reject', id, '--manager', 'mgr-1', '--reason', 'Yoğun dönem']);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Reddedildi/);
  assert.match(readFileSync(path.join(dir, '.leave', 'data.json'), 'utf8'), /"rejectionReason": "Yoğun dönem"/);
  assert.match(leave(['balance', '--employee', 'emp-1']).out, /: 15 gün/);
});

test('wrong usage is explained and exits 1', t => {
  const { leave } = workspace(t);
  for (const [args, message] of [
    [['request', 'delete'], /Bilinmeyen komut/],
    [['request', 'list'], /Eksik seçenek: --manager/],
    [['request', 'approve', '--manager', 'mgr-1'], /talep kimliği/],
    [['balance', '--foo', 'x'], /Geçersiz seçenek/],
    [['request', 'create', '--employee', 'emp-1', '--start', '2026-06-01', '--end', '2026-06-01', '--type', 'Tatil'], /Geçersiz izin türü/]
  ] as const) {
    const r = leave([...args]);
    assert.equal(r.code, 1);
    assert.match(r.err, message);
  }
});

test('a stored request with an invalid date, type or status is reported and never overwritten', t => {
  const { dir, leave, create } = workspace(t);
  const id = idIn(create('2026-06-01', '2026-06-03').out);
  const file = path.join(dir, '.leave', 'data.json');
  const valid = readFileSync(file, 'utf8');
  for (const [from, to] of [['2026-06-01', 'bad'], ['2026-06-03', '2026-05-01'], ['Yıllık İzin', 'Tatil'], ['Beklemede', 'Belirsiz']]) {
    const text = valid.replace(from, to);
    assert.notEqual(text, valid);
    writeFileSync(file, text);
    const r = leave(['request', 'reject', id, '--manager', 'mgr-1']);
    assert.equal(r.code, 1);
    assert.match(r.err, /Veri dosyası bozuk/);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

test('LEAVE_DATA_FILE is used, and a corrupt file is reported and left as it is', t => {
  const { dir, leave } = workspace(t);
  const file = path.join(dir, 'data', 'x.json');
  mkdirSync(path.dirname(file));
  for (const text of ['{ bozuk', '{"employees":[{"id":"emp-1","leaveBalance":null}],"requests":[]}', '{"employees":[{"id":"emp-1","leaveBalance":-5}],"requests":[]}']) {
    writeFileSync(file, text);
    const r = leave(['request', 'create', '--employee', 'emp-1', '--start', '2026-06-01', '--end', '2026-06-01', '--type', 'Diğer'], { LEAVE_DATA_FILE: file });
    assert.equal(r.code, 1);
    assert.match(r.err, /Veri dosyası bozuk/);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

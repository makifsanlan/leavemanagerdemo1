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
const request = { employeeId: 'ayse', type: 'Diğer', createdAt: '2026-05-01T00:00:00.000Z', managerId: 'mgr-1' };
// 0006 sürümünün yazdığı biçim: onaylı talepte düşülen gün yok, tatil listesi yok; tek satır yazılmış.
const PREVIOUS = JSON.stringify({
  employees: [{ id: 'ayse', name: 'Ayşe', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-1' }],
  requests: [
    { id: 'r1', ...request, startDate: '2026-06-05', endDate: '2026-06-08', status: 'Tamamlandı', updatedAt: '2026-05-02T00:00:00.000Z' },
    { id: 'r2', ...request, startDate: '2026-06-15', endDate: '2026-06-16', status: 'Beklemede' },
    { id: 'r3', ...request, startDate: '2026-06-22', endDate: '2026-06-23', status: 'Beklemede' },
    { id: 'r4', ...request, startDate: '2026-06-29', endDate: '2026-06-30', status: 'Beklemede' }
  ]
});
const CREATE = ['request', 'create', '--employee', 'ayse', '--start', '2026-09-01', '--end', '2026-09-02', '--type', 'Diğer'];
const OLD = '20260101T080000000Z';
const BROKEN = '20260102T080000000Z';

function workspace(t: TestContext, text?: string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-backup-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  const backups = `${file}.backups`;
  if (text !== undefined) writeFileSync(file, text);
  const leave = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env: { ...process.env, LEAVE_DATA_FILE: file, TZ: 'Europe/Istanbul' }, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr };
  };
  const names = () => (existsSync(backups) ? readdirSync(backups).sort() : []);
  const read = (name: string) => readFileSync(path.join(backups, name), 'utf8');
  const put = (id: string, content: string) => {
    mkdirSync(backups, { recursive: true });
    writeFileSync(path.join(backups, `${id}.json`), content);
  };
  return { dir, file, backups, leave, names, read, put };
}

test('AC-1, AC-8: every command that changes data leaves one exact copy of the file before it', t => {
  const { file, leave, names, read } = workspace(t, PREVIOUS);
  const commands = [
    ['employee', 'add', '--id', 'can', '--name', 'Can', '--email', 'can@example.com', '--balance', '5', '--manager', 'mgr-1'],
    ['employee', 'update', '--id', 'ayse', '--balance', '12', '--reason', 'Düzeltme'],
    CREATE,
    ['request', 'approve', 'r2', '--manager', 'mgr-1'],
    ['request', 'reject', 'r3', '--manager', 'mgr-1'],
    ['request', 'cancel', 'r4', '--employee', 'ayse'],
    ['request', 'revoke', 'r1', '--manager', 'mgr-1', '--reason', 'Ertelendi'],
    ['holiday', 'add', '--date', '2026-05-27', '--name', 'Bayram'],
    ['holiday', 'remove', '--date', '2026-05-27']
  ];
  for (const command of commands) {
    const [text, before] = [readFileSync(file, 'utf8'), names()];
    const r = leave(...command);
    assert.equal(r.code, 0, `${command.join(' ')}: ${r.err}`);
    assert.doesNotMatch(r.out, /yede/i);
    const added = names().filter(n => !before.includes(n));
    assert.equal(added.length, 1, command.join(' '));
    assert.equal(names().length, before.length + 1);
    assert.equal(read(added[0]), text, command.join(' '));
    assert.notEqual(readFileSync(file, 'utf8'), text);
  }
});

test('AC-2: read-only, refused and wrong commands and the first save leave no backup', t => {
  const { file, backups, leave } = workspace(t, PREVIOUS);
  const cases: [number, string[]][] = [
    [0, ['employee', 'list']], [0, ['employee', 'history', '--id', 'ayse']], [0, ['request', 'list', '--manager', 'mgr-1']],
    [0, ['request', 'history', '--employee', 'ayse']], [0, ['balance', '--employee', 'ayse']], [0, ['holiday', 'list', '--year', '2026']],
    [0, ['report', 'balances']], [0, ['report', 'absences', '--start', '2026-06-01', '--end', '2026-06-30']], [0, ['backup', 'list']],
    [1, ['request', 'approve', 'r2', '--manager', 'mgr-2']], [1, ['request', 'approve', 'yok', '--manager', 'mgr-1']],
    [1, ['employee', 'update', '--id', 'ayse', '--balance', '-1', '--reason', 'x']], [1, ['request', 'sil']]
  ];
  for (const [code, args] of cases) assert.equal(leave(...args).code, code, args.join(' '));
  assert.equal(existsSync(backups), false);
  assert.equal(readFileSync(file, 'utf8'), PREVIOUS);

  const empty = workspace(t);
  assert.equal(empty.leave('holiday', 'add', '--date', '2026-05-27', '--name', 'Bayram').code, 0);
  assert.equal(existsSync(empty.file), true);
  assert.equal(existsSync(empty.backups), false);
});

test('AC-4: when the backup cannot be taken, the command fails and the data stays as it is', t => {
  const { file, backups, leave } = workspace(t, PREVIOUS);
  writeFileSync(backups, 'klasör değil');
  const r = leave(...CREATE);
  assert.equal(r.code, 1);
  assert.match(r.err, /^Hata: Yedek alınamadı, veri değiştirilmedi/);
  assert.equal(readFileSync(file, 'utf8'), PREVIOUS);
});

test('AC-5: the list shows newest first with local time and counts, and marks a broken backup', t => {
  const { leave, put } = workspace(t, PREVIOUS);
  put(OLD, PREVIOUS);
  put(BROKEN, '{');
  put('20260103T080000000Z', '{"employees":[],"requests":[]}');
  const r = leave('backup', 'list');
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.out.split('\n'), [
    '20260103T080000000Z | 2026-01-03 11:00:00 | 0 çalışan | 0 talep',
    `${BROKEN} | 2026-01-02 11:00:00 | bozuk`,
    `${OLD} | 2026-01-01 11:00:00 | 1 çalışan | 4 talep`
  ]);
});

test('AC-5: without backups the list says so and creates nothing', t => {
  const { dir, leave } = workspace(t);
  const r = leave('backup', 'list');
  assert.deepEqual([r.code, r.out], [0, 'Yedek bulunamadı.']);
  assert.deepEqual(readdirSync(dir), []);
});

test('AC-6, AC-8: a restore brings balances and requests back and can itself be undone', t => {
  const { file, leave, names } = workspace(t, PREVIOUS);
  assert.equal(leave('request', 'approve', 'r2', '--manager', 'mgr-1').code, 0);
  const approved = readFileSync(file, 'utf8');
  assert.match(leave('balance', '--employee', 'ayse').out, /: 8 gün/);
  const id = names()[0].replace('.json', '');

  const r = leave('backup', 'restore', '--id', id);
  assert.equal(r.code, 0, r.err);
  const previous = /^Önceki durumun yedeği: (\d{8}T\d{9}Z)$/m.exec(r.out)?.[1] ?? assert.fail(r.out);
  assert.ok(r.out.startsWith(`Yedek geri yüklendi: ${id}\n`));
  assert.equal(readFileSync(file, 'utf8'), PREVIOUS);
  assert.match(leave('balance', '--employee', 'ayse').out, /: 10 gün/);
  assert.match(leave('request', 'list', '--manager', 'mgr-1').out, /^r2 /);

  assert.equal(leave('backup', 'restore', '--id', previous).code, 0);
  assert.equal(readFileSync(file, 'utf8'), approved);
});

test('AC-7: a restore works while the data file is broken or missing', t => {
  const { file, leave, names, read, put } = workspace(t, '{ bozuk');
  put(OLD, PREVIOUS);
  assert.equal(leave('backup', 'list').code, 0);
  assert.equal(leave('backup', 'restore', '--id', OLD).code, 0);
  assert.equal(readFileSync(file, 'utf8'), PREVIOUS);
  assert.equal(names().length, 2);
  assert.equal(read(names()[1]), '{ bozuk');

  rmSync(file);
  const r = leave('backup', 'restore', '--id', OLD);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /yeni yedek alınmadı/);
  assert.equal(readFileSync(file, 'utf8'), PREVIOUS);
  assert.equal(names().length, 2);
});

test('AC-7: a wrong id and a broken backup are refused and change nothing', t => {
  const { dir, file, leave, names, read, put } = workspace(t, PREVIOUS);
  put(OLD, PREVIOUS);
  put(BROKEN, '{');
  writeFileSync(path.join(dir, 'other.json'), '{"employees":[],"requests":[]}');
  const cases: [string[], RegExp][] = [
    [['--id', '20260109T080000000Z'], /^Hata: Yedek bulunamadı/],
    [['--id', '../other'], /^Hata: Yedek bulunamadı/],
    [['--id', path.join(dir, 'other')], /^Hata: Yedek bulunamadı/],
    [['--id', `../data.json.backups/${OLD}`], /^Hata: Yedek bulunamadı/],
    [[], /^Hata: Eksik seçenek: --id/],
    [['--id', BROKEN], /^Hata: Yedek bozuk, geri yüklenmedi/]
  ];
  for (const [args, message] of cases) {
    const r = leave('backup', 'restore', ...args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, message);
    assert.equal(readFileSync(file, 'utf8'), PREVIOUS);
    assert.deepEqual(names(), [`${OLD}.json`, `${BROKEN}.json`]);
    assert.equal(read(`${OLD}.json`), PREVIOUS);
    assert.equal(read(`${BROKEN}.json`), '{');
  }
});

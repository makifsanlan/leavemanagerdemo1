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
// Türkçe harf yalnız adda ve talep yok: tür alanı bozulsaydı dosya zaten reddedilirdi.
const TEXT = JSON.stringify({
  employees: [{ id: 'umit', name: 'Ümit', email: 'umit@example.com', leaveBalance: 10, managerId: 'mgr-1' }],
  requests: []
});

function workspace(t: TestContext) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-encoding-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  const leave = (...args: string[]) => {
    const r = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env: { ...process.env, LEAVE_DATA_FILE: file }, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr };
  };
  return { file, leave };
}

const COMMANDS = [
  ['employee', 'list'],
  ['employee', 'add', '--id', 'can', '--name', 'Can', '--email', 'can@example.com', '--balance', '5', '--manager', 'mgr-1'],
  ['employee', 'update', '--id', 'umit', '--email', 'yeni@example.com'],
  ['employee', 'history', '--id', 'umit'],
  ['balance', '--employee', 'umit'],
  ['request', 'create', '--employee', 'umit', '--start', '2026-06-01', '--end', '2026-06-02', '--type', 'Diğer'],
  ['request', 'list', '--manager', 'mgr-1'],
  ['request', 'approve', 'x', '--manager', 'mgr-1'],
  ['request', 'reject', 'x', '--manager', 'mgr-1']
];

function assertRefused(t: TestContext, bytes: Buffer, commands: string[][]) {
  const { file, leave } = workspace(t);
  writeFileSync(file, bytes);
  for (const command of commands) {
    const r = leave(...command);
    assert.equal(r.code, 1, command.join(' '));
    assert.match(r.err, /^Hata: Veri dosyası UTF-8 değil.*UTF-8 olarak kaydedin/, command.join(' '));
    assert.ok(r.err.includes(file));
    assert.deepEqual(readFileSync(file), bytes);
  }
}

test('CB-1, CB-2: every command refuses a Windows-1254 file and leaves it as it is', t => {
  // Ü, latin1 ve Windows-1254'te aynı bayttır (DC).
  assertRefused(t, Buffer.from(TEXT, 'latin1'), COMMANDS);
});

test('CB-1, CB-2: a UTF-16 file is refused too', t => {
  assertRefused(t, Buffer.from(`\uFEFF${TEXT}`, 'utf16le'), COMMANDS.slice(0, 3));
});

test('PB-1: Turkish letters in a UTF-8 file survive an update', t => {
  const { file, leave } = workspace(t);
  const name = 'Ümit Şığöç İĞÜŞÖÇ’ye';
  writeFileSync(file, TEXT.replace('Ümit', name));
  const r = leave('employee', 'update', '--id', 'umit', '--email', 'yeni@example.com');
  assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).employees[0].name, name);
  assert.ok(leave('employee', 'list').out.includes(name));
});

test('PB-2: a UTF-8 file with a BOM is still a corrupt file', t => {
  const { file, leave } = workspace(t);
  const bytes = Buffer.from(`\uFEFF${TEXT}`);
  writeFileSync(file, bytes);
  const r = leave(...COMMANDS[2]);
  assert.equal(r.code, 1);
  assert.match(r.err, /Veri dosyası bozuk/);
  assert.deepEqual(readFileSync(file), bytes);
});

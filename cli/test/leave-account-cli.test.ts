// Komutlar kendi süreçlerinde çalışır; birbirini etkilemeyenler eşzamanlı başlatılır.
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const CLI = path.resolve(import.meta.dirname, '..', 'src', 'leave-cli.ts');
const TSX = import.meta.resolve('tsx');
const PASSWORD = 'kalici-parola';
const TEMPORARY = 'gecici-parola';

const DATA = {
  employees: [
    { id: 'emp-1', name: 'Ahmet Yılmaz', email: 'ahmet@example.com', leaveBalance: 15, managerId: 'mgr-1' },
    { id: 'emp-2', name: 'Ayşe Demir', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-2' }
  ],
  requests: [
    { id: 'leave-1', employeeId: 'emp-1', startDate: '2026-06-01', endDate: '2026-06-03', type: 'Yıllık İzin', status: 'Beklemede', createdAt: '2026-05-01T09:00:00.000Z', managerId: 'mgr-1' },
    { id: 'leave-2', employeeId: 'emp-1', startDate: '2026-07-01', endDate: '2026-07-02', type: 'Yıllık İzin', status: 'Tamamlandı', createdAt: '2026-05-01T09:00:00.000Z', managerId: 'mgr-1', days: 2 }
  ]
};

interface Ran { code: number | null; out: string; err: string }

const MANAGER_COMMANDS = [
  ['request', 'list'],
  ['request', 'approve', 'leave-1'],
  ['request', 'reject', 'leave-1'],
  ['request', 'revoke', 'leave-2', '--reason', 'Neden']
];
const DATA_COMMANDS = [
  ...MANAGER_COMMANDS,
  ['request', 'create', '--start', '2026-08-03', '--end', '2026-08-03', '--type', 'Diğer'],
  ['request', 'cancel', 'leave-1'],
  ['request', 'history'],
  ['balance'],
  ['employee', 'add', '--id', 'emp-3', '--name', 'Ali', '--email', 'ali@example.com', '--balance', '5', '--manager', 'mgr-1'],
  ['employee', 'list'],
  ['employee', 'update', '--id', 'emp-1', '--name', 'Yeni'],
  ['employee', 'history', '--id', 'emp-1'],
  ['holiday', 'add', '--date', '2026-05-27', '--name', 'Bayram'],
  ['holiday', 'list', '--year', '2026'],
  ['holiday', 'remove', '--date', '2026-05-27'],
  ['report', 'absences', '--start', '2026-06-01', '--end', '2026-06-30'],
  ['report', 'balances'],
  ['backup', 'list'],
  ['backup', 'restore', '--id', '20260101T000000000Z']
];
const ACCOUNT_COMMANDS = [
  ['account', 'add', '--id', 'mgr-9', '--role', 'Yönetici', '--password-stdin'],
  ['account', 'list'],
  ['account', 'reset', '--id', 'emp-1', '--password-stdin'],
  ['account', 'remove', '--id', 'emp-1']
];

function workspace(t: TestContext) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-account-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  const accountFile = `${file}.accounts.json`;
  writeFileSync(file, JSON.stringify(DATA));
  /** Her kişi kendi oturum dosyasını kullanır, ayrı bilgisayardaymış gibi. */
  const as = (person: string, dataFile = file) => (args: string[], ...passwords: string[]) => new Promise<Ran>((resolve, reject) => {
    const env = { ...process.env, LEAVE_DATA_FILE: dataFile, LEAVE_SESSION_FILE: path.join(dir, `session-${person}.json`) };
    const child = spawn(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env, windowsHide: true, timeout: 60_000 });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { out += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { err += chunk; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, out, err }));
    child.stdin.on('error', () => {}); // Komut girdiyi okumadan bitebilir.
    child.stdin.end(passwords.map(p => `${p}\n`).join(''));
  });
  const ok = async (run: Promise<Ran>) => {
    const r = await run;
    assert.equal(r.code, 0, r.err);
    return r.out;
  };
  const setup = async () => {
    await ok(as('hr-1')(['setup', '--id', 'hr-1', '--password-stdin'], PASSWORD, PASSWORD));
    await ok(as('hr-1')(['login', '--id', 'hr-1', '--password-stdin'], PASSWORD));
  };
  const open = async (id: string, role: string) => {
    await ok(as('hr-1')(['account', 'add', '--id', id, '--role', role, '--password-stdin'], TEMPORARY, TEMPORARY));
    await ok(as(id)(['login', '--id', id, '--password-stdin'], TEMPORARY));
    await ok(as(id)(['account', 'password', '--password-stdin'], TEMPORARY, PASSWORD, PASSWORD));
    await ok(as(id)(['login', '--id', id, '--password-stdin'], PASSWORD));
  };
  return { dir, file, accountFile, as, ok, setup, open, data: () => readFileSync(file, 'utf8') };
}

async function refuseAll(runs: Promise<Ran>[], message: RegExp): Promise<void> {
  for (const r of await Promise.all(runs)) {
    assert.equal(r.code, 1, r.out);
    assert.match(r.err, message);
  }
}

// Her testin kendi klasörü vardır; üçü birlikte çalışabilir.
describe('leave accounts', { concurrency: 3 }, () => {
test('AC-1, AC-2: without setup the old options are still required; a mismatched setup stores nothing', async t => {
  const { accountFile, as, ok } = workspace(t);
  const [missing, list, mismatch, noTerminal] = await Promise.all([
    as('x')(['balance']),
    ok(as('x')(['request', 'list', '--manager', 'mgr-1'])),
    as('x')(['setup', '--id', 'hr-1', '--password-stdin'], PASSWORD, 'baska-parola'),
    as('x')(['setup', '--id', 'hr-1'], PASSWORD, PASSWORD)
  ]);
  assert.match(missing.err, /Eksik seçenek: --employee/);
  assert.match(list, /leave-1/);
  assert.equal(mismatch.code, 1);
  assert.match(mismatch.err, /uyuşmuyor/);
  assert.equal(noTerminal.code, 1);
  assert.match(noTerminal.err, /terminal değil/);
  assert.equal(existsSync(accountFile), false);
});

test('AC-3: after setup every data and account command needs a login', async t => {
  const { as, ok, setup, data, accountFile } = workspace(t);
  await setup();
  const before = data();
  const accounts = readFileSync(accountFile, 'utf8');
  const all = [...DATA_COMMANDS, ...ACCOUNT_COMMANDS, ['account', 'password', '--password-stdin']];
  await refuseAll(all.map(args => as('guest')(args, PASSWORD, PASSWORD, PASSWORD)), /Giriş yapın: leave login/);
  assert.equal(data(), before);
  assert.equal(readFileSync(accountFile, 'utf8'), accounts);
  assert.match(await ok(as('guest')(['--help'])), /leave login/);
  assert.match(await ok(as('guest')(['logout'])), /Açık oturum yok/);
  assert.match(await ok(as('hr-1')(['logout'])), /Çıkış yapıldı/);
  await refuseAll([as('hr-1')(['employee', 'list'])], /Giriş yapın/);
});

test('AC-3, AC-8: another name of the data file does not bypass the login', async t => {
  const { dir, file, as, setup, data } = workspace(t);
  await setup();
  const before = data();
  let alias = `${file}::$DATA`; // Windows'ta aynı dosyanın başka yazımı; bağlantı açmak orada yetki ister.
  if (process.platform !== 'win32') {
    mkdirSync(path.join(dir, 'other'));
    alias = path.join(dir, 'other', 'link.json');
    symlinkSync(file, alias);
  }
  await refuseAll([['employee', 'list'], ['request', 'approve', 'leave-1', '--manager', 'mgr-1']].map(args => as('guest', alias)(args)), /Giriş yapın/);
  assert.equal(data(), before);
});

test('AC-5, AC-6: a temporary password allows only changing it; account commands are for HR', async t => {
  const { as, ok, setup, data } = workspace(t);
  await setup();
  const hr = as('hr-1');
  const employee = as('emp-1');
  await refuseAll([hr(['account', 'add', '--id', 'emp-1', '--role', 'Patron', '--password-stdin'], TEMPORARY, TEMPORARY)], /Geçersiz rol/);
  await refuseAll([hr(['account', 'add', '--id', 'emp-9', '--role', 'Çalışan', '--password-stdin'], TEMPORARY, TEMPORARY)], /Çalışan bulunamadı/);
  assert.match(await ok(hr(['account', 'add', '--id', 'emp-1', '--role', 'Çalışan', '--password-stdin'], TEMPORARY, TEMPORARY)), /emp-1 \| Çalışan \| geçici parola/);
  assert.match(await ok(employee(['login', '--id', 'emp-1', '--password-stdin'], TEMPORARY)), /Çalışan \| oturum bitişi: [\s\S]*geçici/);
  const before = data();
  await refuseAll([...DATA_COMMANDS, ...ACCOUNT_COMMANDS].map(args => employee(args, PASSWORD, PASSWORD)), /Parolanız geçici/);
  assert.equal(data(), before);

  await ok(employee(['account', 'password', '--password-stdin'], TEMPORARY, PASSWORD, PASSWORD));
  await refuseAll([employee(['balance'])], /Giriş yapın/);
  await refuseAll([employee(['login', '--id', 'emp-1', '--password-stdin'], TEMPORARY)], /Giriş başarısız/);
  await ok(employee(['login', '--id', 'emp-1', '--password-stdin'], PASSWORD));
  assert.match(await ok(employee(['balance'])), /15 gün/);
  await refuseAll(ACCOUNT_COMMANDS.map(args => employee(args, PASSWORD, PASSWORD)), /Yetkisiz/);
  assert.match(await ok(hr(['account', 'list'])), /hr-1 \| İK\r?\nemp-1 \| Çalışan\r?\n$/);
});

test('AC-7, AC-9: an employee acts and looks only in their own name', async t => {
  const { as, ok, setup, open, data } = workspace(t);
  await setup();
  await open('emp-1', 'Çalışan');
  await open('emp-2', 'Çalışan');
  const employee = as('emp-1');
  const before = data();
  const create = ['request', 'create', '--start', '2026-08-03', '--end', '2026-08-04', '--type', 'Diğer'];
  await refuseAll([
    employee([...create, '--employee', 'emp-2']),
    employee(['request', 'cancel', 'leave-1', '--employee', 'emp-2']),
    // Sahibinin kimliği yazılınca servisin sahiplik denetimi geçer; yalnız giriş kuralı durdurur.
    as('emp-2')(['request', 'cancel', 'leave-1', '--employee', 'emp-1']),
    employee(['request', 'history', '--employee', 'emp-2']),
    employee(['balance', '--employee', 'emp-2']),
    ...MANAGER_COMMANDS.map(args => employee([...args, '--manager', 'mgr-1']))
  ], /Yetkisiz işlem/);
  assert.equal(data(), before);
  assert.match(await ok(employee(create)), /emp-1 \| 2026-08-03/);
  assert.match(await ok(employee(['request', 'cancel', 'leave-1', '--employee', 'emp-1'])), /İptal Edildi/);
  assert.match(await ok(employee(['request', 'history'])), /leave-1/);
  assert.match(await ok(as('hr-1')(['balance', '--employee', 'emp-2'])), /10 gün/);
});

test('AC-8: only the logged-in manager of the request decides on it', async t => {
  const { as, ok, setup, open, data } = workspace(t);
  await setup();
  await open('mgr-1', 'Yönetici');
  await open('mgr-2', 'Yönetici');
  const before = data();
  await refuseAll([
    ...MANAGER_COMMANDS.map(args => as('hr-1')(args)),
    ...MANAGER_COMMANDS.map(args => as('mgr-2')([...args, '--manager', 'mgr-1'])),
    ...MANAGER_COMMANDS.slice(1).map(args => as('mgr-2')(args)),
    as('mgr-2')(['balance', '--employee', 'emp-1'])
  ], /Yetkisiz işlem/);
  assert.equal(data(), before);
  const manager = as('mgr-1');
  assert.match(await ok(manager(['request', 'list'])), /leave-1/);
  assert.match(await ok(manager(['request', 'approve', 'leave-1'])), /Tamamlandı/);
  assert.match(await ok(manager(['request', 'revoke', 'leave-2', '--reason', 'Neden'])), /2 gün iade/);
  assert.match(await ok(manager(['balance', '--employee', 'emp-1'])), /14 gün/);
});

test('AC-10, AC-11: restoring a backup keeps the passwords, and no file holds one in clear', async t => {
  const { dir, as, ok, setup, open } = workspace(t);
  await setup();
  const hr = as('hr-1');
  await ok(hr(['holiday', 'add', '--date', '2026-05-27', '--name', 'Bayram']));
  await open('emp-1', 'Çalışan');
  const id = /\d{8}T\d{9}Z/.exec(await ok(hr(['backup', 'list'])))?.[0] ?? assert.fail('yedek yok');
  await ok(hr(['backup', 'restore', '--id', id]));
  assert.match(await ok(as('emp-1')(['login', '--id', 'emp-1', '--password-stdin'], PASSWORD)), /Giriş yapıldı/);

  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile());
  assert.ok(files.length >= 5);
  for (const f of files) {
    const text = readFileSync(path.join(f.parentPath, f.name), 'utf8');
    assert.ok(!text.includes(PASSWORD) && !text.includes(TEMPORARY), f.name);
  }
});

test('AC-10: a password typed on the command line is refused and not repeated', async t => {
  const { as } = workspace(t);
  const r = await as('x')(['login', '--id', 'hr-1', PASSWORD]);
  assert.equal(r.code, 1);
  assert.match(r.err, /parola komut satırına yazılmaz/);
  assert.ok(!r.err.includes(PASSWORD));
});

test('AC-11: with a corrupt account file no data command runs and the file is kept', async t => {
  const { as, setup, data, accountFile } = workspace(t);
  await setup();
  const valid = readFileSync(accountFile, 'utf8');
  const before = data();
  const login = ['login', '--id', 'hr-1', '--password-stdin'];
  for (const text of ['', '[]', '{ bozuk', valid.replace('"İK"', '"Yönetici"')]) {
    writeFileSync(accountFile, text);
    const commands = text === '' ? DATA_COMMANDS : [['employee', 'list'], ['request', 'approve', 'leave-1', '--manager', 'mgr-1']];
    await refuseAll([...commands.map(args => as('hr-1')(args)), as('hr-1')(login, PASSWORD),
      as('hr-1')(['setup', '--id', 'hr-2', '--password-stdin'], PASSWORD, PASSWORD)], /Hesap dosyası bozuk/);
    assert.equal(readFileSync(accountFile, 'utf8'), text);
  }
  assert.equal(data(), before);
});
});

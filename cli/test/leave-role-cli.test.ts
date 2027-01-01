// Hesaplar ve oturumlar süreç açmadan hazırlanır; denenen komutlar kendi süreçlerinde çalışır.
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { AccountService } from '../src/application/account-service.ts';
import type { PasswordHasher } from '../src/application/account-stores.ts';
import type { Role } from '../src/domain/account.ts';
import { JsonAccountStore } from '../src/infrastructure/json-account-store.ts';
import { SessionFile } from '../src/infrastructure/session-file.ts';

const CLI = path.resolve(import.meta.dirname, '..', 'src', 'leave-cli.ts');
const TSX = import.meta.resolve('tsx');
const TEMPORARY = 'gecici-parola';
const PASSWORD = 'kalici-parola';
const BACKUP = '20260101T000000000Z';

const leave = (id: string, employeeId: string, managerId: string, status: string) => ({
  id, employeeId, startDate: '2026-06-01', endDate: '2026-06-02', type: 'Yıllık İzin', status, createdAt: '2026-05-01T09:00:00.000Z', managerId,
  ...(status === 'Tamamlandı' ? { days: 2 } : {})
});
const DATA = {
  employees: [
    { id: 'emp-1', name: 'Ahmet Yılmaz', email: 'ahmet@example.com', leaveBalance: 15, managerId: 'mgr-1' },
    { id: 'emp-2', name: 'Ayşe Demir', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-2' },
    { id: 'hr-1', name: 'Hale Kaya', email: 'hale@example.com', leaveBalance: 7, managerId: 'mgr-2' }
  ],
  requests: [
    leave('leave-1', 'emp-1', 'mgr-1', 'Tamamlandı'),
    // emp-2'yi eski yöneticisi mgr-1 onaylamıştı; rapor güncel ekibe göredir.
    leave('leave-2', 'emp-2', 'mgr-1', 'Tamamlandı'),
    { ...leave('leave-3', 'emp-2', 'mgr-2', 'Beklemede'), startDate: '2026-07-01', endDate: '2026-07-01' }
  ],
  holidays: [{ date: '2026-05-27', name: 'Bayram' }]
};
const PEOPLE: [string, Role][] = [['emp-1', 'Çalışan'], ['mgr-1', 'Yönetici'], ['mgr-3', 'Yönetici']];

const ABSENCES = ['report', 'absences', '--start', '2026-06-01', '--end', '2026-06-30'];
const BALANCES = ['report', 'balances'];
const EMPLOYEE_COMMANDS = [
  ['employee', 'list'],
  ['employee', 'history', '--id', 'emp-2'],
  ['employee', 'update', '--id', 'emp-2', '--balance', '30', '--reason', 'Neden'],
  ['employee', 'add', '--id', 'emp-3', '--name', 'Ali', '--email', 'ali@example.com', '--balance', '5', '--manager', 'mgr-1']
];
const HOLIDAY_CHANGES = [
  ['holiday', 'remove', '--date', '2026-05-27'],
  ['holiday', 'add', '--date', '2026-05-28', '--name', 'Bayram 2']
];
const BACKUP_COMMANDS = [['backup', 'list'], ['backup', 'restore', '--id', BACKUP]];

const ACCOUNT_COMMANDS = [
  ['account', 'list'],
  ['account', 'add', '--id', 'mgr-9', '--role', 'Yönetici', '--password-stdin'],
  ['account', 'reset', '--id', 'mgr-9', '--password-stdin'],
  ['account', 'remove', '--id', 'mgr-9']
];

// Bu testler parola girmez; yalnız biçimi geçerli bir özet, hazırlığı hızlandırır.
const HASHER: PasswordHasher = { hash: () => `scrypt$131072$8$1$${'0'.repeat(32)}$${'0'.repeat(64)}`, verify: () => true };

interface Ran { code: number | null; out: string; err: string }

function workspace(t: TestContext, { setUp = true } = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-role-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  const backups = `${file}.backups`;
  writeFileSync(file, JSON.stringify(DATA));
  mkdirSync(backups);
  writeFileSync(path.join(backups, `${BACKUP}.json`), JSON.stringify({ ...DATA, requests: [] }));
  const session = (person: string) => path.join(dir, `session-${person}.json`);

  if (setUp) {
    const service = (person: string) => new AccountService(new JsonAccountStore(file), new SessionFile(session(person)), HASHER);
    const hr = service('hr-1');
    hr.setUp('hr-1', PASSWORD);
    hr.login('hr-1', PASSWORD);
    for (const [id, role] of PEOPLE) {
      hr.addAccount(hr.currentAccount(), id, role, TEMPORARY, true);
      const own = service(id);
      own.login(id, TEMPORARY);
      own.changePassword(own.currentAccount(), TEMPORARY, PASSWORD);
      own.login(id, PASSWORD);
    }
  }

  const as = (person: string, dataFile = file) => (args: string[]) => new Promise<Ran>((resolve, reject) => {
    const env = { ...process.env, LEAVE_DATA_FILE: dataFile, LEAVE_SESSION_FILE: session(person) };
    const child = spawn(process.execPath, ['--import', TSX, CLI, ...args], { cwd: dir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { out += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { err += chunk; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, out, err }));
  });
  const ok = async (run: Promise<Ran>) => {
    const r = await run;
    assert.equal(r.code, 0, r.err);
    return r.out;
  };
  /** Veri dosyası ve yedeklerin tamamı. */
  const stored = () => [readFileSync(file, 'utf8'), ...readdirSync(backups).sort().map(f => f + readFileSync(path.join(backups, f), 'utf8'))];
  const refused = async (people: string[], commands: string[][], message: RegExp, dataFile = file) => {
    const before = stored();
    for (const r of await Promise.all(people.flatMap(p => commands.map(c => as(p, dataFile)(c))))) {
      assert.equal(r.code, 1, r.out);
      assert.match(r.err, message);
      assert.equal(r.out, '');
      assert.doesNotMatch(r.err, /Ayşe|Ahmet|ayse@/);
    }
    assert.deepEqual(stored(), before);
  };
  return { dir, file, backups, as, ok, refused, stored };
}

// Her testin kendi klasörü vardır; üçü birlikte çalışabilir.
describe('leave roles', { concurrency: 3 }, () => {
  test('AC-1: without setup the restricted commands work without a login', async t => {
    const { file, as, ok } = workspace(t, { setUp: false });
    const guest = as('guest');
    const reads = [ABSENCES, BALANCES, ['holiday', 'list', '--year', '2026'], ...EMPLOYEE_COMMANDS.slice(0, 2), BACKUP_COMMANDS[0]];
    await Promise.all(reads.map(args => ok(guest(args))));
    for (const args of [...EMPLOYEE_COMMANDS.slice(2), ...HOLIDAY_CHANGES, BACKUP_COMMANDS[1]]) await ok(guest(args));
    assert.equal(existsSync(`${file}.accounts.json`), false);
    for (const r of await Promise.all(ACCOUNT_COMMANDS.map(args => guest(args)))) {
      assert.equal(r.code, 1);
      assert.match(r.err, /Önce kurulum yapın/);
    }
  });

  test('AC-2: only HR sees and changes employee records', async t => {
    const { as, ok, refused } = workspace(t);
    await refused(['emp-1', 'mgr-1'], EMPLOYEE_COMMANDS, /İK rolü ister/);
    const hr = as('hr-1');
    assert.match(await ok(hr(EMPLOYEE_COMMANDS[0])), /emp-1[\s\S]*emp-2/);
    assert.match(await ok(hr(EMPLOYEE_COMMANDS[2])), /30 gün/);
    assert.match(await ok(hr(EMPLOYEE_COMMANDS[1])), /10 → 30 gün/);
    assert.match(await ok(hr(EMPLOYEE_COMMANDS[3])), /emp-3/);
  });

  test('AC-3: a manager cannot take over an employee to approve their leave', async t => {
    const { refused } = workspace(t);
    await refused(['mgr-1'], [['employee', 'update', '--id', 'emp-2', '--manager', 'mgr-1']], /İK rolü ister/);
    await refused(['mgr-1'], [['request', 'approve', 'leave-3']], /Yetkisiz işlem/);
  });

  test('AC-4, AC-5: HR reports on everyone, a manager only on the current team', async t => {
    const { as, ok, refused } = workspace(t);
    const run = (person: string, ...more: string[]) => Promise.all([ABSENCES, BALANCES].map(r => ok(as(person)([...r, ...more]))));
    const [all, team, own, named, empty] = await Promise.all([
      run('hr-1'), run('hr-1', '--manager', 'mgr-2'), run('mgr-1'), run('mgr-1', '--manager', 'mgr-1'), run('mgr-3')
    ]);
    for (const out of all) assert.match(out, /emp-1[\s\S]*emp-2/);
    for (const out of team) {
      assert.match(out, /emp-2/);
      assert.doesNotMatch(out, /emp-1/);
    }
    for (const out of own) {
      assert.match(out, /emp-1/);
      assert.doesNotMatch(out, /emp-2|hr-1/);
    }
    assert.deepEqual(named, own);
    for (const out of empty) assert.match(out, /Bu yöneticiye bağlı çalışan bulunamadı/);
    await refused(['mgr-1'], [[...ABSENCES, '--manager', 'mgr-2'], [...BALANCES, '--manager', 'mgr-2']], /adına işlem yapamazsınız/);
  });

  test('AC-6: the employee role gets no report', async t => {
    const { refused } = workspace(t);
    await refused(['emp-1'], [ABSENCES, BALANCES, [...ABSENCES, '--manager', 'mgr-1'], [...BALANCES, '--manager', 'mgr-1']], /Yönetici veya İK rolü/);
  });

  test('AC-7: everyone lists holidays, only HR changes them', async t => {
    const { as, ok, refused } = workspace(t);
    const list = ['holiday', 'list', '--year', '2026'];
    for (const out of await Promise.all(['emp-1', 'mgr-1', 'hr-1'].map(p => ok(as(p)(list))))) assert.match(out, /2026-05-27 \| Bayram/);
    await refused(['emp-1', 'mgr-1'], HOLIDAY_CHANGES, /İK rolü ister/);
    for (const args of HOLIDAY_CHANGES) await ok(as('hr-1')(args));
    const after = await ok(as('hr-1')(list));
    assert.match(after, /2026-05-28 \| Bayram 2/);
    assert.doesNotMatch(after, /2026-05-27/);
  });

  test('AC-8: only HR lists and restores backups', async t => {
    const { as, ok, refused, stored } = workspace(t);
    await refused(['emp-1', 'mgr-1'], BACKUP_COMMANDS, /İK rolü ister/);
    assert.match(await ok(as('hr-1')(BACKUP_COMMANDS[0])), new RegExp(BACKUP));
    await ok(as('hr-1')(BACKUP_COMMANDS[1]));
    assert.deepEqual(JSON.parse(stored()[0]).requests, []);
  });

  test('AC-2, AC-8: a backup cannot be opened as the data file once accounts are set up', async t => {
    const { dir, backups, refused } = workspace(t);
    const link = path.join(dir, 'link');
    symlinkSync(backups, link, 'junction');
    const message = /Yedek dosyası veri dosyası olarak açılamaz/;
    for (const folder of [backups, link]) {
      await refused(['emp-1', 'guest'], EMPLOYEE_COMMANDS.slice(0, 3), message, path.join(folder, `${BACKUP}.json`));
      // Henüz olmayan bir ad da sahte yedek bırakabilirdi.
      await refused(['emp-1'], [EMPLOYEE_COMMANDS[3]], message, path.join(folder, '20990101T000000000Z.json'));
    }
  });

  test('AC-8: before the first backup, another letter case of its folder is refused too', async t => {
    const { dir, file, backups, as } = workspace(t);
    rmSync(backups, { recursive: true });
    const before = readdirSync(dir).sort();
    for (const suffix of ['.backups', '.BACKUPS', '.Backups']) {
      const r = await as('guest', path.join(`${file}${suffix}`, '20990101T000000000Z.json'))(EMPLOYEE_COMMANDS[3]);
      assert.equal(r.code, 1, r.out);
      assert.match(r.err, /Yedek dosyası veri dosyası olarak açılamaz/);
    }
    assert.deepEqual(readdirSync(dir).sort(), before);
  });

  test('AC-1: without setup a backup still opens as a data file', async t => {
    const { backups, as, ok } = workspace(t, { setUp: false });
    assert.match(await ok(as('guest', path.join(backups, `${BACKUP}.json`))(['employee', 'list'])), /emp-1/);
  });

  test('AC-9: HR can correct their own balance and the change is recorded', async t => {
    const { as, ok } = workspace(t);
    const hr = as('hr-1');
    await ok(hr(['employee', 'update', '--id', 'hr-1', '--balance', '9', '--reason', 'Devir düzeltmesi']));
    assert.match(await ok(hr(['employee', 'history', '--id', 'hr-1'])), /7 → 9 gün \| Devir düzeltmesi/);
  });
});

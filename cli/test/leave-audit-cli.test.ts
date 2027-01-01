// Hesaplar ve oturumlar süreç açmadan hazırlanır; denenen komutlar kendi süreçlerinde çalışır.
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { AccountService } from '../src/application/account-service.ts';
import type { PasswordHasher } from '../src/application/account-stores.ts';
import type { Role } from '../src/domain/account.ts';
import type { AuditEntry } from '../src/domain/audit.ts';
import { JsonAccountStore } from '../src/infrastructure/json-account-store.ts';
import { SessionFile } from '../src/infrastructure/session-file.ts';

const CLI = path.resolve(import.meta.dirname, '..', 'src', 'leave-cli.ts');
const TSX = import.meta.resolve('tsx');
const TEMPORARY = 'gecici-parola';
const PASSWORD = 'kalici-parola';
const BACKUP = '20260101T000000000Z';
// Hazırlıkta parola girilmez; yalnız biçimi geçerli bir özet, hazırlığı hızlandırır.
const HASHER: PasswordHasher = { hash: () => `scrypt$131072$8$1$${'0'.repeat(32)}$${'0'.repeat(64)}`, verify: () => true };

const request = (id: string, employeeId: string, managerId: string, day: string, status: string) => ({
  id, employeeId, startDate: day, endDate: day, type: 'Yıllık İzin', status, createdAt: '2026-05-01T09:00:00.000Z', managerId,
  ...(status === 'Tamamlandı' ? { days: 1 } : {})
});
const DATA = {
  employees: [
    { id: 'emp-1', name: 'Ahmet Yılmaz', email: 'ahmet@example.com', leaveBalance: 15, managerId: 'mgr-1' },
    { id: 'emp-2', name: 'Ayşe Demir', email: 'ayse@example.com', leaveBalance: 10, managerId: 'mgr-2' }
  ],
  requests: [
    request('leave-1', 'emp-1', 'mgr-1', '2026-06-01', 'Beklemede'),
    request('leave-2', 'emp-1', 'mgr-1', '2026-06-02', 'Beklemede'),
    request('leave-3', 'emp-1', 'mgr-1', '2026-06-03', 'Beklemede'),
    request('leave-4', 'emp-1', 'mgr-1', '2026-06-04', 'Tamamlandı')
  ],
  holidays: [{ date: '2026-05-27', name: 'Bayram' }]
};
const PEOPLE: [string, Role][] = [['mgr-1', 'Yönetici'], ['mgr-2', 'Yönetici'], ['emp-1', 'Çalışan'], ['emp-2', 'Çalışan']];

const CREATE = ['request', 'create', '--start', '2026-08-03', '--end', '2026-08-03', '--type', 'Diğer'];
const ADD_ACCOUNT = (id: string) => ['account', 'add', '--id', id, '--role', 'Yönetici', '--password-stdin'];
/** Kayıt bırakan işlemler: kim, komut, girilen parolalar, beklenen alanlar. */
const CHANGES: [string, string[], string[], Partial<AuditEntry>][] = [
  ['emp-1', CREATE, [], { action: 'talep açıldı', subject: 'emp-1' }],
  ['mgr-1', ['request', 'approve', 'leave-1'], [], { action: 'talep onaylandı', subject: 'emp-1', requestId: 'leave-1' }],
  ['mgr-1', ['request', 'reject', 'leave-2', '--reason', 'gizli-neden'], [], { action: 'talep reddedildi', subject: 'emp-1', requestId: 'leave-2' }],
  ['emp-1', ['request', 'cancel', 'leave-3'], [], { action: 'talep iptal edildi', subject: 'emp-1', requestId: 'leave-3' }],
  ['mgr-1', ['request', 'revoke', 'leave-4', '--reason', 'gizli-neden'], [], { action: 'onaylanmış izin iptal edildi', subject: 'emp-1', requestId: 'leave-4' }],
  ['hr-1', ['employee', 'add', '--id', 'emp-3', '--name', 'Ali', '--email', 'ali@example.com', '--balance', '5', '--manager', 'mgr-1'], [], { action: 'çalışan eklendi', subject: 'emp-3', manager: { to: 'mgr-1' } }],
  ['hr-1', ['employee', 'update', '--id', 'emp-2', '--name', 'Yeni Ad', '--manager', 'mgr-2'], [], { action: 'çalışan güncellendi', subject: 'emp-2' }],
  ['hr-1', ['employee', 'update', '--id', 'emp-2', '--balance', '30', '--reason', 'gizli-neden', '--manager', 'mgr-1'], [], { action: 'çalışan güncellendi', subject: 'emp-2', balance: { from: 10, to: 30 }, manager: { from: 'mgr-2', to: 'mgr-1' } }],
  ['hr-1', ['holiday', 'add', '--date', '2026-05-28', '--name', 'Bayram 2'], [], { action: 'tatil eklendi', target: '2026-05-28' }],
  ['hr-1', ['holiday', 'remove', '--date', '2026-05-27'], [], { action: 'tatil silindi', target: '2026-05-27' }],
  ['hr-1', ['backup', 'restore', '--id', BACKUP], [], { action: 'yedekten dönüldü', target: BACKUP }],
  ['hr-1', ADD_ACCOUNT('mgr-9'), [TEMPORARY, TEMPORARY], { action: 'hesap açıldı', subject: 'mgr-9' }],
  ['hr-1', ['account', 'reset', '--id', 'mgr-9', '--password-stdin'], [TEMPORARY, TEMPORARY], { action: 'parola sıfırlandı', subject: 'mgr-9' }]
];

interface Ran { code: number | null; out: string; err: string }

function workspace(t: TestContext, { setUp = true } = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-audit-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  const auditFile = `${file}.audit.jsonl`;
  writeFileSync(file, JSON.stringify(DATA));
  mkdirSync(`${file}.backups`);
  writeFileSync(path.join(`${file}.backups`, `${BACKUP}.json`), JSON.stringify(DATA));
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

  const as = (person: string, extra: NodeJS.ProcessEnv = {}) => (args: string[], ...passwords: string[]) => new Promise<Ran>((resolve, reject) => {
    const env = { ...process.env, TZ: 'Europe/Istanbul', LEAVE_DATA_FILE: file, LEAVE_SESSION_FILE: session(person), ...extra };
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
  const list = (person: string, ...more: string[]) => ok(as(person)(['audit', 'list', ...more]));
  const entries = () => (existsSync(auditFile) ? readFileSync(auditFile, 'utf8').split('\n').slice(0, -1).map(l => JSON.parse(l) as AuditEntry) : []);
  /** Klasördeki bütün dosyalar ve içerikleri. */
  const stored = () => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
    .map(f => path.join(f.parentPath, f.name)).sort().map(f => `${f}\n${readFileSync(f, 'utf8')}`);
  const refuse = async (runs: Promise<Ran>[], message: RegExp) => {
    for (const r of await Promise.all(runs)) {
      assert.equal(r.code, 1, r.out);
      assert.match(r.err, message);
    }
  };
  return { dir, file, auditFile, session, as, ok, list, entries, stored, refuse };
}

// Her testin kendi klasörü vardır; üçü birlikte çalışabilir.
describe('leave audit', { concurrency: 3 }, () => {
  test('AC-1, AC-2: nothing is recorded before setup, and setup is the first entry', async t => {
    const { auditFile, as, ok, entries } = workspace(t, { setUp: false });
    const guest = as('guest');
    await ok(guest(['holiday', 'add', '--date', '2026-05-28', '--name', 'Bayram 2']));
    await ok(guest(['request', 'approve', 'leave-1', '--manager', 'mgr-1']));
    await ok(guest(['backup', 'restore', '--id', BACKUP]));
    assert.equal(existsSync(auditFile), false);
    const r = await guest(['audit', 'list']);
    assert.equal(r.code, 1);
    assert.match(r.err, /Önce kurulum yapın/);
    await ok(guest(['setup', '--id', 'hr-1', '--password-stdin'], PASSWORD, PASSWORD));
    assert.deepEqual(entries().map(e => [e.actor, e.action, e.subject]), [['hr-1', 'kurulum yapıldı', 'hr-1']]);
  });

  test('AC-2, AC-4: every change leaves exactly one entry with the right fields and no secret', async t => {
    const { auditFile, as, ok, list, entries } = workspace(t);
    const expectOne = async (actor: string, run: Promise<Ran>, expected: Partial<AuditEntry>) => {
      const count = entries().length;
      const start = Date.now();
      const out = await ok(run);
      const all = entries();
      assert.equal(all.length, count + 1, expected.action);
      const { id: _id, at, ...rest } = all.at(-1)!;
      assert.ok(Date.parse(at) >= start && Date.parse(at) <= Date.now(), at);
      const requestId = expected.action === 'talep açıldı' ? /leave-[0-9a-f-]{36}/.exec(out)?.[0] : expected.requestId;
      assert.deepEqual(rest, { actor, ...expected, ...(requestId === undefined ? {} : { requestId }) });
    };
    for (const [person, args, passwords, expected] of CHANGES) await expectOne(person, as(person)(args, ...passwords), expected);
    // Yeni hesap geçici parolasını kendisi değiştirir, sonra silinir.
    await ok(as('mgr-9')(['login', '--id', 'mgr-9', '--password-stdin'], TEMPORARY));
    await expectOne('mgr-9', as('mgr-9')(['account', 'password', '--password-stdin'], TEMPORARY, PASSWORD, PASSWORD), { action: 'parola değiştirildi', subject: 'mgr-9' });
    await expectOne('hr-1', as('hr-1')(['account', 'remove', '--id', 'mgr-9']), { action: 'hesap silindi', subject: 'mgr-9' });

    const out = await list('hr-1');
    assert.match(out, /hr-1 \| çalışan güncellendi \| ilgili: emp-2 \| bakiye: 10 → 30 gün \| yönetici: mgr-2 → mgr-1/);
    assert.equal(out.trim().split('\n').length, CHANGES.length + 2);
    for (const text of [out, readFileSync(auditFile, 'utf8')]) assert.doesNotMatch(text, /parola-|-parola|scrypt|gizli-neden/);
  });

  test('AC-3: reading, refused and failed commands, login and logout leave no entry', async t => {
    const { auditFile, as, ok, refuse } = workspace(t);
    await ok(as('hr-1')(ADD_ACCOUNT('mgr-9'), TEMPORARY, TEMPORARY));
    const before = readFileSync(auditFile, 'utf8');
    const hr = as('hr-1');
    await Promise.all([['employee', 'list'], ['report', 'balances'], ['holiday', 'list', '--year', '2026'], ['backup', 'list'], ['account', 'list'], ['audit', 'list']].map(c => ok(hr(c))));
    await refuse([
      as('emp-1')(['holiday', 'add', '--date', '2026-05-28', '--name', 'X']),
      as('mgr-2')(['request', 'approve', 'leave-1']),
      as('guest')(CREATE)
    ], /Yetkisiz işlem|Oturum açık değil/);
    for (const args of [['backup', 'restore', '--id', '20990101T000000000Z'], ['employee', 'update', '--id', 'yok', '--name', 'X'], ['account', 'remove', '--id', 'hr-1']]) {
      assert.equal((await hr(args)).code, 1);
    }
    await ok(as('mgr-9')(['login', '--id', 'mgr-9', '--password-stdin'], TEMPORARY));
    await refuse([as('mgr-9')(['audit', 'list'])], /Parolanız geçici/); // Geçici parolayla kayıt da görülemez.
    await ok(as('mgr-9')(['logout']));
    assert.equal(readFileSync(auditFile, 'utf8'), before);
  });

  test('AC-5, AC-6: each role sees its own part', async t => {
    const { as, ok, list } = workspace(t);
    await ok(as('emp-1')(CREATE));
    await ok(as('emp-2')(CREATE));
    await ok(as('hr-1')(['holiday', 'add', '--date', '2026-05-28', '--name', 'Bayram 2']));
    const people = ['emp-1', 'emp-2', 'mgr-1', 'mgr-2', 'hr-1'];
    const seen = await Promise.all(people.map(async p => (await list(p)).trim().split('\n').map(l => l.split(' | ')[1]).sort()));
    assert.deepEqual(seen, [['emp-1', 'hr-1'], ['emp-2', 'hr-1'], ['emp-1', 'hr-1'], ['emp-2', 'hr-1'], ['emp-1', 'emp-2', 'hr-1']]);
  });

  test('AC-7: HR approving through a new manager account is visible to the employee and the manager', async t => {
    const { as, ok, list } = workspace(t);
    const hr = as('hr-1');
    const other = as('mgr-x');
    await ok(hr(ADD_ACCOUNT('mgr-x'), TEMPORARY, TEMPORARY));
    await ok(hr(['employee', 'update', '--id', 'emp-1', '--manager', 'mgr-x']));
    await ok(other(['login', '--id', 'mgr-x', '--password-stdin'], TEMPORARY));
    await ok(other(['account', 'password', '--password-stdin'], TEMPORARY, PASSWORD, PASSWORD));
    await ok(other(['login', '--id', 'mgr-x', '--password-stdin'], PASSWORD));
    await ok(other(['request', 'approve', 'leave-1']));
    await ok(hr(['employee', 'update', '--id', 'emp-1', '--manager', 'mgr-1']));
    await ok(hr(['account', 'remove', '--id', 'mgr-x']));
    const [employee, manager, unrelated] = await Promise.all([list('emp-1'), list('mgr-1'), list('mgr-2')]);
    for (const out of [employee, manager]) {
      assert.match(out, /hr-1 \| çalışan güncellendi \| ilgili: emp-1 \| yönetici: mgr-x → mgr-1\n.*mgr-x \| talep onaylandı \| ilgili: emp-1 \| talep: leave-1\n.*hr-1 \| çalışan güncellendi \| ilgili: emp-1 \| yönetici: mgr-1 → mgr-x/);
    }
    assert.match(unrelated, /İşlem kaydı bulunamadı/);
  });

  test('AC-8: with a damaged or read-only log no change happens, reading goes on', async t => {
    const { auditFile, as, ok, stored, refuse } = workspace(t);
    await ok(as('hr-1')(['holiday', 'add', '--date', '2026-05-29', '--name', 'Bayram 3']));
    const all = () => [
      ...CHANGES.map(([person, args, passwords]) => as(person)(args[0] === 'account' && args[1] === 'reset' ? args.map(a => (a === 'mgr-9' ? 'mgr-2' : a)) : args, ...passwords)),
      as('hr-1')(['account', 'remove', '--id', 'mgr-2'])
    ];
    const valid = readFileSync(auditFile, 'utf8');
    writeFileSync(auditFile, `${valid}{ bozuk`);
    let before = stored();
    await refuse([...all(), as('hr-1')(['audit', 'list'])], /İşlem kaydı bozuk/);
    await ok(as('hr-1')(['employee', 'list']));
    assert.deepEqual(stored(), before);

    writeFileSync(auditFile, valid);
    chmodSync(auditFile, 0o444);
    t.after(() => { if (existsSync(auditFile)) chmodSync(auditFile, 0o644); });
    before = stored();
    await refuse(all(), /İşlem kaydı yazılamadı/);
    assert.deepEqual(stored(), before);
  });

  test('AC-9: a restore keeps the log, and no setting lets a command erase it', async t => {
    const { file, auditFile, as, ok, entries, stored, refuse } = workspace(t);
    const hr = as('hr-1');
    await ok(hr(['holiday', 'add', '--date', '2026-05-28', '--name', 'Bayram 2']));
    await ok(hr(['backup', 'restore', '--id', BACKUP]));
    assert.deepEqual(entries().map(e => [e.action, e.target]), [['tatil eklendi', '2026-05-28'], ['yedekten dönüldü', BACKUP]]);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), DATA);

    await ok(hr(ADD_ACCOUNT('mgr-9'), TEMPORARY, TEMPORARY));
    const before = stored();
    for (const companion of [auditFile, `${file}.accounts.json`]) {
      await ok(as('x', { LEAVE_SESSION_FILE: companion })(['logout']));
      await refuse([as('x', { LEAVE_SESSION_FILE: companion })(['login', '--id', 'mgr-9', '--password-stdin'], TEMPORARY)], /Oturum dosyası değil/);
      for (const name of [companion, companion.toUpperCase()]) {
        if (name !== companion && process.platform !== 'win32') continue;
        const wrong = as('x', { LEAVE_DATA_FILE: name });
        await refuse([wrong(['backup', 'list']), wrong(['employee', 'list']), wrong(['setup', '--id', 'x', '--password-stdin'], PASSWORD, PASSWORD)], /veri dosyası olarak açılamaz/);
      }
    }
    assert.deepEqual(stored(), before);
  });

  test('AC-10: newest first in local time, with an inclusive local date filter', async t => {
    const { auditFile, as, list, refuse } = workspace(t);
    // İstanbul UTC+3: 21:00Z ertesi günün 00:00'ıdır.
    const at = ['2026-05-31T20:59:59.000Z', '2026-05-31T21:00:00.000Z', '2026-06-01T20:59:59.000Z', '2026-06-01T21:00:00.000Z'];
    writeFileSync(auditFile, at.map((time, i) => `${JSON.stringify({ id: `k${i}`, at: time, actor: 'hr-1', action: 'tatil eklendi', target: `t${i}` })}\n`).join(''));
    const targets = async (...more: string[]) => (await list('hr-1', ...more)).match(/t\d$/gm);
    const [all, day, from, until, none] = await Promise.all([
      list('hr-1'), targets('--start', '2026-06-01', '--end', '2026-06-01'), targets('--start', '2026-06-01'),
      targets('--end', '2026-06-01'), list('hr-1', '--start', '2026-07-01')
    ]);
    assert.match(all, /^2026-06-02 00:00:00 \| hr-1 \| tatil eklendi \| t3\n2026-06-01 23:59:59 .*t2\n2026-06-01 00:00:00 .*t1\n2026-05-31 23:59:59 .*t0\r?\n$/);
    assert.deepEqual([day, from, until], [['t2', 't1'], ['t3', 't2', 't1'], ['t2', 't1', 't0']]);
    assert.match(none, /İşlem kaydı bulunamadı/);
    const hr = as('hr-1');
    await refuse([hr(['audit', 'list', '--start', '2026-02-30']), hr(['audit', 'list', '--end', 'dün'])], /Geçersiz tarih/);
    await refuse([hr(['audit', 'list', '--start', '2026-06-02', '--end', '2026-06-01'])], /önce olamaz/);
  });
});

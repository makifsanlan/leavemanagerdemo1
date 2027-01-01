// Hesap servisi: saat ve özetleyici sahtedir, 8 saat sınırı beklemeden denenir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AccountService } from '../src/application/account-service.ts';
import type { AccountStore, PasswordHasher, SessionStore } from '../src/application/account-stores.ts';
import { SESSION_MS } from '../src/domain/account.ts';
import type { Account } from '../src/domain/account.ts';
import { ScryptHasher } from '../src/infrastructure/scrypt-hasher.ts';

const PASSWORD = 'dogru-parola';
const START = Date.parse('2026-06-01T09:00:00Z');

class Accounts implements AccountStore {
  public saved: Account[] | undefined;
  public load(): Account[] | undefined { return structuredClone(this.saved); }
  public save(accounts: Account[]): void { this.saved = structuredClone(accounts); }
}

class Sessions implements SessionStore {
  public token: string | undefined;
  public load(): string | undefined { return this.token; }
  public save(token: string): void { this.token = token; }
  public clear(): void { this.token = undefined; }
}

const hasher: PasswordHasher = { hash: p => `#${p}`, verify: (p, h) => h === `#${p}` };

function office() {
  const accounts = new Accounts();
  const clock = { now: START };
  const device = () => {
    const sessions = new Sessions();
    return { sessions, service: new AccountService(accounts, sessions, hasher, () => clock.now) };
  };
  const main = device();
  main.service.setUp('hr-1', PASSWORD);
  main.service.login('hr-1', PASSWORD);
  return { accounts, clock, device, ...main, hr: main.service.currentAccount() };
}

test('AC-2: setup opens one HR account and refuses to run again', () => {
  const { service, accounts } = office();
  assert.deepEqual(accounts.saved?.map(a => [a.id, a.role, a.temporary]), [['hr-1', 'İK', false]]);
  const before = accounts.load();
  assert.throws(() => service.setUp('hr-2', PASSWORD), /Kurulum zaten yapılmış/);
  assert.deepEqual(accounts.load(), before);
});

test('AC-2: a password has 8 to 128 characters and no control character', () => {
  for (const [password, valid] of [['a'.repeat(7), false], ['a'.repeat(8), true], ['a'.repeat(128), true], ['a'.repeat(129), false], ['parola\nparola', false]] as const) {
    const accounts = new Accounts();
    const service = new AccountService(accounts, new Sessions(), hasher);
    if (valid) service.setUp('hr-1', password);
    else assert.throws(() => service.setUp('hr-1', password), /Geçersiz parola/);
    assert.equal(accounts.saved !== undefined, valid);
  }
});

test('AC-3: a session is valid until 8 hours after login and is not extended by use', () => {
  const { service, clock } = office();
  clock.now = START + SESSION_MS - 1;
  assert.equal(service.currentAccount().id, 'hr-1');
  clock.now = START + 8 * 60 * 60 * 1000;
  assert.throws(() => service.currentAccount(), /süresi dolmuş/);
});

test('AC-3: a new login closes the session on the other device, and logout closes its own', () => {
  const { service, sessions, device } = office();
  const other = device();
  other.service.login('hr-1', PASSWORD);
  assert.throws(() => service.currentAccount(), /Oturum açık değil/);
  const token = other.sessions.token;
  assert.equal(other.service.logout(), true);
  assert.equal(other.service.logout(), false);
  // Anahtarın kopyası da çıkıştan sonra geçmez.
  sessions.token = token;
  assert.throws(() => service.currentAccount(), /Oturum açık değil/);
});

test('AC-4: a wrong password and an unknown id give the same error and keep the session', () => {
  const { service } = office();
  const messages = [['hr-1', 'yanlis-parola'], ['yok-1', PASSWORD]].map(([id, password]) => {
    try {
      service.login(id, password);
      return assert.fail('giriş reddedilmeliydi');
    } catch (e) {
      return e instanceof Error ? e.message : '';
    }
  });
  assert.match(messages[0], /Giriş başarısız/);
  assert.equal(messages[0], messages[1]);
  assert.equal(service.currentAccount().id, 'hr-1');
});

test('AC-5: only HR manages accounts', () => {
  const { service, accounts, hr } = office();
  service.addAccount(hr, 'mgr-1', 'Yönetici', PASSWORD, false);
  service.addAccount(hr, 'emp-1', 'Çalışan', PASSWORD, true);
  const before = accounts.load();
  for (const id of ['mgr-1', 'emp-1']) {
    const actor = before?.find(a => a.id === id) ?? assert.fail(id);
    for (const action of [
      () => service.addAccount(actor, 'x-1', 'Yönetici', PASSWORD, false),
      () => service.listAccounts(actor),
      () => service.resetPassword(actor, 'emp-1', PASSWORD),
      () => service.removeAccount(actor, 'emp-1')
    ]) assert.throws(action, /yalnız İK/);
  }
  assert.deepEqual(accounts.load(), before);
  assert.deepEqual(service.listAccounts(hr).map(a => a.id), ['hr-1', 'mgr-1', 'emp-1']);
});

test('AC-5: invalid account operations are refused and change nothing', () => {
  const { service, accounts, hr } = office();
  const before = accounts.load();
  assert.throws(() => service.addAccount(hr, 'hr-1', 'İK', PASSWORD, false), /zaten var/);
  assert.throws(() => service.addAccount(hr, 'emp-9', 'Çalışan', PASSWORD, false), /Çalışan bulunamadı/);
  assert.throws(() => service.addAccount(hr, 'a b', 'Yönetici', PASSWORD, false), /Geçersiz hesap kimliği/);
  assert.throws(() => service.resetPassword(hr, 'yok-1', PASSWORD), /Hesap bulunamadı/);
  assert.throws(() => service.removeAccount(hr, 'yok-1'), /Hesap bulunamadı/);
  assert.throws(() => service.removeAccount(hr, 'hr-1'), /Son İK hesabı/);
  assert.deepEqual(accounts.load(), before);
  service.addAccount(hr, 'hr-2', 'İK', PASSWORD, false);
  assert.equal(service.removeAccount(hr, 'hr-1').id, 'hr-1');
});

test('AC-5: reset and removal close the session of the account', () => {
  const { service, device, hr } = office();
  service.addAccount(hr, 'mgr-1', 'Yönetici', PASSWORD, false);
  const other = device();
  other.service.login('mgr-1', PASSWORD);
  service.resetPassword(hr, 'mgr-1', 'gecici-parola');
  assert.throws(() => other.service.currentAccount(), /Oturum açık değil/);
  other.service.login('mgr-1', 'gecici-parola');
  assert.equal(other.service.currentAccount().temporary, true);
  service.removeAccount(hr, 'mgr-1');
  assert.throws(() => other.service.currentAccount(), /Oturum açık değil/);
});

test('AC-5: a removal or reset that lands while a password is being checked is not undone', () => {
  const accounts = new Accounts();
  let during: (() => void) | undefined;
  // Özet hesabı yavaştır; o sırada başka bir süreç hesapları değiştirebilir.
  const interrupted = <T>(result: T): T => {
    const run = during;
    during = undefined;
    run?.();
    return result;
  };
  const slow: PasswordHasher = { hash: p => interrupted(hasher.hash(p)), verify: (p, h) => interrupted(hasher.verify(p, h)) };
  const sessions = new Sessions(); // İK'nın iki penceresi aynı oturumu kullanır.
  const hrSide = new AccountService(accounts, sessions, hasher);
  const service = new AccountService(accounts, sessions, slow);
  const managerSide = new AccountService(accounts, new Sessions(), hasher);
  const hr = hrSide.setUp('hr-1', PASSWORD);
  hrSide.login('hr-1', PASSWORD);
  const ids = () => accounts.saved?.map(a => a.id);
  const addManager = () => hrSide.addAccount(hr, 'mgr-1', 'Yönetici', PASSWORD, false);

  const manager = addManager();
  during = () => { hrSide.removeAccount(hr, 'mgr-1'); };
  assert.throws(() => service.login('mgr-1', PASSWORD), /Giriş başarısız/);
  assert.deepEqual(ids(), ['hr-1']);

  addManager();
  during = () => { hrSide.resetPassword(hr, 'mgr-1', 'gecici-parola'); };
  assert.throws(() => service.login('mgr-1', PASSWORD), /Giriş başarısız/);
  assert.throws(() => managerSide.login('mgr-1', PASSWORD), /Giriş başarısız/);

  hrSide.resetPassword(hr, 'mgr-1', PASSWORD);
  during = () => { hrSide.resetPassword(hr, 'mgr-1', 'gecici-parola'); };
  assert.throws(() => service.changePassword(manager, PASSWORD, 'yeni-parola'), /bu sırada değişti/);
  assert.equal(managerSide.login('mgr-1', 'gecici-parola').temporary, true);

  during = () => { hrSide.removeAccount(hr, 'mgr-1'); };
  service.addAccount(hr, 'mgr-2', 'Yönetici', PASSWORD, false);
  assert.deepEqual(ids(), ['hr-1', 'mgr-2']);

  addManager();
  during = () => { hrSide.removeAccount(hr, 'mgr-1'); };
  service.resetPassword(hr, 'mgr-2', 'gecici-parola');
  assert.deepEqual(ids(), ['hr-1', 'mgr-2']);
});

test('AC-3, AC-5: HR whose access ends while a password is being entered changes no account', () => {
  const endings: [string, (o: ReturnType<typeof office>, other: AccountService, hr2: Account) => void][] = [
    ['removed', (_o, other, hr2) => { other.removeAccount(hr2, 'hr-1'); }],
    ['reset', (_o, other, hr2) => { other.resetPassword(hr2, 'hr-1', 'gecici-parola'); }],
    ['logged out', o => { o.service.logout(); }],
    ['expired', o => { o.clock.now = START + SESSION_MS; }],
    ['replaced on this computer', o => { o.service.login('hr-2', PASSWORD); }]
  ];
  const actions: [string, (s: AccountService, hr: Account) => void][] = [
    ['add', (s, hr) => { s.addAccount(hr, 'hr-9', 'İK', PASSWORD, false); }],
    ['reset', (s, hr) => { s.resetPassword(hr, 'hr-2', 'ele-gecirildi'); }]
  ];
  for (const [ending, end] of endings) {
    for (const [action, act] of actions) {
      const o = office();
      const hr2 = o.service.addAccount(o.hr, 'hr-2', 'İK', PASSWORD, false);
      const other = o.device().service;
      other.login('hr-2', PASSWORD);
      let after: Account[] | undefined;
      const open = new AccountService(o.accounts, o.sessions, {
        ...hasher,
        hash: p => { end(o, other, hr2); after = o.accounts.load(); return hasher.hash(p); }
      }, () => o.clock.now);
      assert.throws(() => act(open, o.hr), /Oturum açık değil|başka bir hesapla/, `${action}, ${ending}`);
      assert.ok(after);
      assert.deepEqual(o.accounts.load(), after, `${action}, ${ending}`);
    }
  }
});

test('AC-2: two setups at the same time open one account', () => {
  const accounts = new Accounts();
  const first = new AccountService(accounts, new Sessions(), hasher);
  const second = new AccountService(accounts, new Sessions(), {
    ...hasher,
    hash: p => { first.setUp('hr-1', PASSWORD); return hasher.hash(p); }
  });
  assert.throws(() => second.setUp('hr-2', PASSWORD), /Kurulum zaten yapılmış/);
  assert.deepEqual(accounts.saved?.map(a => a.id), ['hr-1']);
});

test('AC-6: changing the password needs the old one, a different new one, and closes the session', () => {
  const { service, sessions, accounts, hr } = office();
  const before = accounts.load();
  assert.throws(() => service.changePassword(hr, 'yanlis-parola', 'yeni-parola'), /Eski parola yanlış/);
  assert.throws(() => service.changePassword(hr, PASSWORD, PASSWORD), /aynı olamaz/);
  assert.deepEqual(accounts.load(), before);
  const token = sessions.token;
  service.changePassword(hr, PASSWORD, 'yeni-parola');
  assert.throws(() => service.currentAccount(), /Oturum açık değil/);
  // Anahtarın kopyası da parola değişince geçmez.
  sessions.token = token;
  assert.throws(() => service.currentAccount(), /Oturum açık değil/);
  assert.throws(() => service.login('hr-1', PASSWORD), /Giriş başarısız/);
  assert.equal(service.login('hr-1', 'yeni-parola').id, 'hr-1');
});

test('AC-10: stored hashes are salted, hide the password and verify only it', () => {
  const real = new ScryptHasher();
  const hash = real.hash(PASSWORD);
  assert.ok(!hash.includes(PASSWORD));
  assert.notEqual(real.hash(PASSWORD), hash);
  assert.equal(real.verify(PASSWORD, hash), true);
  assert.equal(real.verify('yanlis-parola', hash), false);
});

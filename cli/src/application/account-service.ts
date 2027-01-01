import { createHash, randomBytes } from 'node:crypto';
import {
  normalizePassword,
  SESSION_MS,
  UnauthenticatedError,
  validateAccountId,
  validatePassword
} from '../domain/account.ts';
import type { Account, Role } from '../domain/account.ts';
import { InvalidStateError, NotFoundError, UnauthorizedError, ValidationError } from '../domain/leave.ts';
import type { AuditAction } from '../domain/audit.ts';
import type { AccountStore, PasswordHasher, SessionStore } from './account-stores.ts';
import { unrecorded } from './audit-recorder.ts';
import type { Recorder } from './audit-recorder.ts';

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export class AccountService {
  private readonly accounts: AccountStore;
  private readonly sessions: SessionStore;
  private readonly hasher: PasswordHasher;
  private readonly now: () => number;
  private readonly recorderFor: (actor: string) => Recorder;

  constructor(
    accounts: AccountStore,
    sessions: SessionStore,
    hasher: PasswordHasher,
    now: () => number = Date.now,
    recorderFor: (actor: string) => Recorder = () => unrecorded
  ) {
    this.accounts = accounts;
    this.sessions = sessions;
    this.hasher = hasher;
    this.now = now;
    this.recorderFor = recorderFor;
  }

  /** Giriş ve çıkış dışındaki her hesap değişikliği işlem kaydıyla birlikte yazılır. */
  private save(accounts: Account[], actor: string, action: AuditAction, subject: string): void {
    this.recorderFor(actor)({ action, subject }, () => this.accounts.save(accounts));
  }

  public isSetUp(): boolean {
    return this.accounts.load() !== undefined;
  }

  public assertNotSetUp(): void {
    if (this.isSetUp()) throw new InvalidStateError('Kurulum zaten yapılmış. Hesapları İK açar: leave account add');
  }

  /** İlk İK hesabını açar; yalnız hiç hesap yokken çalışır. */
  public setUp(id: string, password: string): Account {
    this.assertNotSetUp();
    const account = this.createAccount(id, 'İK', password, false);
    this.assertNotSetUp(); // Özet hesaplanırken başka bir kurulum bitmiş olabilir.
    this.save([account], id, 'kurulum yapıldı', id);
    return account;
  }

  public login(id: string, password: string): Account & { session: { expiresAt: number } } {
    const known = this.loadAccounts().find(a => a.id === id);
    const given = normalizePassword(password);
    // Bilinmeyen kimlikte de özet hesaplanır; yoksa yanıt süresi hangi hesapların var olduğunu gösterirdi.
    const valid = known ? this.hasher.verify(given, known.passwordHash) : (this.hasher.hash(given), false);
    // Özet yavaştır: liste yeniden okunmazsa bu sırada yapılan silme veya sıfırlama geri alınırdı.
    const accounts = this.loadAccounts();
    const account = accounts.find(a => a.id === id && a.passwordHash === known?.passwordHash);
    if (!account || !valid) throw new UnauthenticatedError('Giriş başarısız: kimlik veya parola yanlış.');

    const token = randomBytes(32).toString('hex');
    const session = { tokenHash: hashToken(token), expiresAt: this.now() + SESSION_MS };
    account.session = session;
    // Oturum dosyası yazılamazsa hesaptaki açık oturum kapanmasın.
    this.sessions.save(token);
    this.accounts.save(accounts);
    return { ...account, session };
  }

  /** Açık oturum yoksa false. */
  public logout(): boolean {
    const token = this.sessions.load();
    // Hesap dosyası okunamasa da bu bilgisayardaki anahtar kalmasın.
    this.sessions.clear();
    if (token === undefined) return false;
    const accounts = this.accounts.load() ?? [];
    const account = this.findBySession(accounts, token);
    if (!account) return false;
    delete account.session;
    this.accounts.save(accounts);
    return true;
  }

  public currentAccount(): Account {
    const accounts = this.loadAccounts();
    const token = this.sessions.load();
    const account = token === undefined ? undefined : this.findBySession(accounts, token);
    if (!account) throw new UnauthenticatedError('Oturum açık değil veya süresi dolmuş. Giriş yapın: leave login --id <id>');
    return account;
  }

  /** İK'nın verdiği parola geçicidir. */
  public addAccount(actor: Account, id: string, role: Role, password: string, isEmployee: boolean): Account {
    assertHr(actor);
    const account = this.createAccount(id, role, password, true);
    this.assertStillHr(actor);
    const accounts = this.loadAccounts();
    if (accounts.some(a => a.id === id)) throw new ValidationError(`Bu hesap zaten var: ${id}`);
    if (role === 'Çalışan' && !isEmployee) throw new NotFoundError(`Çalışan bulunamadı: ${id}`);
    this.save([...accounts, account], actor.id, 'hesap açıldı', id);
    return account;
  }

  public listAccounts(actor: Account): Account[] {
    assertHr(actor);
    return this.loadAccounts();
  }

  public resetPassword(actor: Account, id: string, password: string): Account {
    assertHr(actor);
    const passwordHash = this.hasher.hash(validatePassword(password));
    this.assertStillHr(actor);
    const accounts = this.loadAccounts();
    const account = findAccount(accounts, id);
    account.passwordHash = passwordHash;
    account.temporary = true;
    delete account.session;
    this.save(accounts, actor.id, 'parola sıfırlandı', id);
    return account;
  }

  public removeAccount(actor: Account, id: string): Account {
    assertHr(actor);
    const accounts = this.loadAccounts();
    const account = findAccount(accounts, id);
    const remaining = accounts.filter(a => a !== account);
    if (!remaining.some(a => a.role === 'İK')) throw new InvalidStateError(`Son İK hesabı silinemez: ${id}`);
    this.save(remaining, actor.id, 'hesap silindi', id);
    return account;
  }

  /** Oturumu da kapatır; yeni parolayla yeniden giriş gerekir. */
  public changePassword(actor: Account, oldPassword: string, newPassword: string): void {
    const { passwordHash: oldHash } = findAccount(this.loadAccounts(), actor.id);
    const old = normalizePassword(oldPassword);
    if (!this.hasher.verify(old, oldHash)) throw new UnauthorizedError('Eski parola yanlış.');
    const password = validatePassword(newPassword);
    if (password === old) throw new ValidationError('Yeni parola eskisiyle aynı olamaz.');
    const passwordHash = this.hasher.hash(password);
    const accounts = this.loadAccounts();
    const account = findAccount(accounts, actor.id);
    if (account.passwordHash !== oldHash) throw new InvalidStateError('Parola bu sırada değişti. Yeniden giriş yapın.');
    account.passwordHash = passwordHash;
    account.temporary = false;
    delete account.session;
    this.save(accounts, actor.id, 'parola değiştirildi', actor.id);
    this.sessions.clear();
  }

  /** Parola sorusu uzun süre açık kalabilir; yetki kayıttan hemen önce yeniden denetlenir. */
  private assertStillHr(actor: Account): void {
    const current = this.currentAccount();
    if (current.id !== actor.id) {
      throw new UnauthenticatedError('Bu sırada başka bir hesapla giriş yapıldı; işlem yapılmadı.');
    }
    assertHr(current);
  }

  private createAccount(id: string, role: Role, password: string, temporary: boolean): Account {
    return { id: validateAccountId(id), role, passwordHash: this.hasher.hash(validatePassword(password)), temporary };
  }

  private loadAccounts(): Account[] {
    const accounts = this.accounts.load();
    if (!accounts) throw new InvalidStateError('Henüz hesap yok. Önce kurulum yapın: leave setup --id <id>');
    return accounts;
  }

  private findBySession(accounts: Account[], token: string): Account | undefined {
    const tokenHash = hashToken(token);
    return accounts.find(a => a.session?.tokenHash === tokenHash && this.now() < a.session.expiresAt);
  }
}

function assertHr(actor: Account): void {
  if (actor.role !== 'İK') throw new UnauthorizedError('Yetkisiz işlem: hesapları yalnız İK yönetebilir.');
}

function findAccount(accounts: Account[], id: string): Account {
  const account = accounts.find(a => a.id === id);
  if (!account) throw new NotFoundError(`Hesap bulunamadı: ${id}`);
  return account;
}

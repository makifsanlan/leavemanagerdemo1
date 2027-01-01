import * as os from 'node:os';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { authorize } from './application/access-policy.ts';
import type { Access } from './application/access-policy.ts';
import { AccountService } from './application/account-service.ts';
import { recorderFor, unrecorded } from './application/audit-recorder.ts';
import type { AuditLog } from './application/audit-recorder.ts';
import type { Backup, BackupStore } from './application/leave-repository.ts';
import { LeaveService } from './application/leave-service.ts';
import { parseRole, ROLES } from './domain/account.ts';
import type { Account } from './domain/account.ts';
import { canSee } from './domain/audit.ts';
import type { AuditEntry } from './domain/audit.ts';
import { assertDate, countLeaveDays, LEAVE_TYPES, LeaveError, NotFoundError, parseLeaveType, requestDays, ValidationError } from './domain/leave.ts';
import type { Employee, Holiday, LeaveRequest } from './domain/leave.ts';
import { realPath } from './infrastructure/files.ts';
import { JsonAccountStore } from './infrastructure/json-account-store.ts';
import { JsonAuditLog } from './infrastructure/json-audit-log.ts';
import { JsonLeaveRepository } from './infrastructure/json-leave-repository.ts';
import { ScryptHasher } from './infrastructure/scrypt-hasher.ts';
import { SessionFile } from './infrastructure/session-file.ts';
import { passwordReader } from './password-prompt.ts';
import type { AskPassword } from './password-prompt.ts';

const HELP = `leave — izin talebi yönetimi

  leave employee add --id <id> --name <ad> --email <e-posta> --balance <gün> --manager <id>
  leave employee list
  leave employee update --id <id> [--name <ad>] [--email <e-posta>] [--manager <id>] [--balance <gün> --reason <neden>]
  leave employee history --id <id>
  leave request create --employee <id> --start <YYYY-AA-GG> --end <YYYY-AA-GG> --type <tür>
  leave request list --manager <id>
  leave request approve <talep> --manager <id>
  leave request reject <talep> --manager <id> [--reason <metin>]
  leave request cancel <talep> --employee <id>
  leave request history --employee <id>
  leave request revoke <talep> --manager <id> --reason <neden>
  leave holiday add --date <YYYY-AA-GG> --name <ad>
  leave holiday list --year <YYYY>
  leave holiday remove --date <YYYY-AA-GG>
  leave report absences --start <YYYY-AA-GG> --end <YYYY-AA-GG> [--manager <id>]
  leave report balances [--manager <id>]
  leave balance --employee <id>
  leave backup list
  leave backup restore --id <yedek>
  leave setup --id <id>
  leave login --id <id>
  leave logout
  leave account add --id <id> --role <rol>
  leave account list
  leave account reset --id <id>
  leave account remove --id <id>
  leave account password
  leave audit list [--start <YYYY-AA-GG>] [--end <YYYY-AA-GG>]

Kurulumdan (setup) sonra her komut giriş ister. İzin talebi ve bakiye komutlarında --employee ve --manager
yazılmazsa giriş yapan kişi geçerlidir; raporlarda Yönetici kendi ekibini, İK herkesi görür.
Parola gizli sorulur; betikler --password-stdin ile girdiden satır satır verebilir.
Roller: ${ROLES.join(', ')}

İzin türleri: ${LEAVE_TYPES.join(', ')}
Veri dosyası: .leave/data.json (LEAVE_DATA_FILE ile değiştirilebilir)`;

type Values = Record<string, string | undefined>;

interface Auth {
  accounts: AccountService;
  ask: AskPassword;
  audit: AuditLog;
  /** Giriş yapan kişi; yalnız giriş isteyen komutlarda vardır. */
  account?: Account;
}

interface Command {
  /** Zorunludur: kuralı yazılmamış komut derlenmez. */
  access: Access;
  required: string[];
  optional?: string[];
  takesRequestId?: boolean;
  asksPassword?: boolean;
  run: (service: LeaveService, values: Values, requestId: string, backups: BackupStore, auth: Auth) => string | Promise<string>;
}

function describe(service: LeaveService, ...requests: LeaveRequest[]): string {
  const holidays = service.getAddedHolidays();
  return requests.map(r =>
    `${r.id} | ${r.employeeId} | ${r.startDate} – ${r.endDate} (${requestDays(r, holidays)} gün) | ${r.type} | ${r.status}`
    + (r.cancellationReason === undefined ? '' : ` | neden: ${r.cancellationReason}`)
  ).join('\n');
}

const noEmployees = (managerId?: string): string =>
  managerId === undefined ? 'Kayıtlı çalışan bulunamadı.' : 'Bu yöneticiye bağlı çalışan bulunamadı.';

const describeHoliday = (h: Holiday): string => `${h.date} | ${h.name}`;

function describeEmployee(e: Employee): string {
  return `${e.id} | ${e.name} | ${e.leaveBalance} gün | yönetici: ${e.managerId ?? '—'}`;
}

// sv-SE, yerel saati YYYY-AA-GG SS:DD:SS biçiminde yazar.
function describeBackup({ id, takenAt, counts }: Backup): string {
  const content = counts ? `${counts.employees} çalışan | ${counts.requests} talep` : 'bozuk';
  return `${id} | ${localTime(takenAt)} | ${content}`;
}

const localTime = (date: Date): string => date.toLocaleString('sv-SE');

function describeEntry(e: AuditEntry): string {
  return [
    localTime(new Date(e.at)), e.actor, e.action,
    e.subject && `ilgili: ${e.subject}`,
    e.requestId && `talep: ${e.requestId}`,
    e.target,
    e.balance && `bakiye: ${e.balance.from} → ${e.balance.to} gün`,
    e.manager && `yönetici: ${e.manager.from ?? '—'} → ${e.manager.to}`
  ].filter(Boolean).join(' | ');
}

/** Giriş yapanın görebildiği kayıtlar, en yeniden eskiye; süzgeç yerel güne göredir. */
function listAudit(service: LeaveService, audit: AuditLog, account: Account, start?: string, end?: string): AuditEntry[] {
  if (start !== undefined) assertDate(start);
  if (end !== undefined) assertDate(end);
  if (start !== undefined && end !== undefined) countLeaveDays(start, end); // ters aralıkta hata verir
  const managers = new Map(account.role === 'Yönetici' ? service.listEmployees().map(e => [e.id, e.managerId]) : []);
  return audit.load().reverse().filter(entry => {
    if (!canSee(account, entry, id => managers.get(id))) return false;
    const day = localTime(new Date(entry.at)).slice(0, 10);
    return (start === undefined || start <= day) && (end === undefined || day <= end);
  });
}

const describeAccount = (a: Account): string => `${a.id} | ${a.role}${a.temporary ? ' | geçici parola' : ''}`;

async function askTwice(ask: AskPassword, label: string): Promise<string> {
  const password = await ask(label);
  if (await ask(`${label} (tekrar)`) !== password) throw new ValidationError('Parolalar uyuşmuyor.');
  return password;
}

// Number('1e2') ve Number('0x10') da sayı verir; yalnız rakam kabul edilir.
const parseBalance = (text: string): number => (/^\d+$/.test(text) ? Number(text) : NaN);

const COMMANDS: Record<string, Command> = {
  'employee add': {
    access: 'hr',
    required: ['id', 'name', 'email', 'balance', 'manager'],
    run: (service, v) => {
      const employee = service.registerEmployee({
        id: v.id!,
        name: v.name!,
        email: v.email!,
        leaveBalance: parseBalance(v.balance!),
        managerId: v.manager!
      });
      return `Çalışan eklendi.\n${describeEmployee(employee)}`;
    }
  },
  'employee list': {
    access: 'hr',
    required: [],
    run: service => service.listEmployees().map(describeEmployee).join('\n') || 'Kayıtlı çalışan bulunamadı.'
  },
  'employee update': {
    access: 'hr',
    required: ['id'],
    optional: ['name', 'email', 'manager', 'balance', 'reason'],
    run: (service, v) => {
      const { employee, transferred } = service.updateEmployee(v.id!, {
        name: v.name,
        email: v.email,
        managerId: v.manager,
        leaveBalance: v.balance === undefined ? undefined : parseBalance(v.balance)
      }, v.reason);
      const note = transferred ? `\n${transferred} bekleyen talep yeni yöneticiye geçti.` : '';
      return `Çalışan güncellendi.\n${describeEmployee(employee)}${note}`;
    }
  },
  'employee history': {
    access: 'hr',
    required: ['id'],
    run: (service, v) => service.getBalanceHistory(v.id!)
      .map(c => `${c.changedAt} | ${c.previousBalance} → ${c.newBalance} gün | ${c.reason}`)
      .join('\n') || 'Bakiye değişikliği bulunamadı.'
  },
  'request create': {
    access: 'self',
    required: ['employee', 'start', 'end', 'type'],
    run: (service, v) => {
      const request = service.createLeaveRequest(v.employee!, v.start!, v.end!, parseLeaveType(v.type!));
      return `İzin talebi oluşturuldu.\n${describe(service, request)}`;
    }
  },
  'request list': {
    access: 'manager',
    required: ['manager'],
    run: (service, v) => {
      return describe(service, ...service.getPendingRequests(v.manager)) || 'Bekleyen izin talebi bulunamadı.';
    }
  },
  'request approve': {
    access: 'manager',
    required: ['manager'],
    takesRequestId: true,
    run: (service, v, id) => `İzin talebi onaylandı.\n${describe(service, service.approveRequest(id, v.manager!))}`
  },
  'request reject': {
    access: 'manager',
    required: ['manager'],
    optional: ['reason'],
    takesRequestId: true,
    run: (service, v, id) => `İzin talebi reddedildi.\n${describe(service, service.rejectRequest(id, v.manager!, v.reason))}`
  },
  'request cancel': {
    access: 'self',
    required: ['employee'],
    takesRequestId: true,
    run: (service, v, id) => `İzin talebi iptal edildi.\n${describe(service, service.cancelRequest(id, v.employee!))}`
  },
  'request history': {
    access: 'view',
    required: ['employee'],
    run: (service, v) => describe(service, ...service.getEmployeeRequests(v.employee!)) || 'İzin talebi bulunamadı.'
  },
  'request revoke': {
    access: 'manager',
    required: ['manager', 'reason'],
    takesRequestId: true,
    run: (service, v, id) => {
      const { request, balance } = service.revokeRequest(id, v.manager!, v.reason!);
      return `Onaylanmış izin iptal edildi, ${request.days} gün iade edildi.\n${describe(service, request)}\nYeni bakiye: ${balance} gün`;
    }
  },
  'holiday add': {
    access: 'hr',
    required: ['date', 'name'],
    run: (service, v) => `Tatil eklendi.\n${describeHoliday(service.addHoliday(v.date!, v.name!))}`
  },
  'holiday list': {
    access: 'login',
    required: ['year'],
    run: (service, v) => service.listHolidays(v.year!).map(describeHoliday).join('\n')
  },
  'holiday remove': {
    access: 'hr',
    required: ['date'],
    run: (service, v) => `Tatil silindi.\n${describeHoliday(service.removeHoliday(v.date!))}`
  },
  'report absences': {
    access: 'team',
    required: ['start', 'end'],
    optional: ['manager'],
    run: (service, v) => {
      const absences = service.listAbsences(v.start!, v.end!, v.manager);
      if (!absences.length) {
        return service.listBalances(v.manager).length ? 'Bu aralıkta onaylanmış izin bulunamadı.' : noEmployees(v.manager);
      }
      return absences.map(({ employee: e, request: r, days }) =>
        `${e.id} | ${e.name} | ${r.startDate} – ${r.endDate} (${days} gün) | ${r.type}`).join('\n');
    }
  },
  'report balances': {
    access: 'team',
    required: [],
    optional: ['manager'],
    run: (service, v) => service.listBalances(v.manager)
      .map(({ employee: e, pendingDays }) => `${e.id} | ${e.name} | ${e.leaveBalance} gün | bekleyen: ${pendingDays} gün`)
      .join('\n') || noEmployees(v.manager)
  },
  balance: {
    access: 'view',
    required: ['employee'],
    run: (service, v) => {
      const employee = service.getEmployee(v.employee!);
      if (!employee) throw new NotFoundError(`Çalışan bulunamadı: ${v.employee}`);
      return `${employee.name}: ${employee.leaveBalance} gün`;
    }
  },
  'backup list': {
    access: 'hr',
    required: [],
    run: (_service, _v, _id, backups) => backups.listBackups().map(describeBackup).join('\n') || 'Yedek bulunamadı.'
  },
  'backup restore': {
    access: 'hr',
    required: ['id'],
    run: (_service, v, _id, backups, { audit, account }) => {
      const record = account ? recorderFor(audit, account.id) : unrecorded;
      const previous = record({ action: 'yedekten dönüldü', target: v.id! }, () => backups.restoreBackup(v.id!));
      return `Yedek geri yüklendi: ${v.id}\n`
        + (previous === undefined ? 'Veri dosyası olmadığı için yeni yedek alınmadı.' : `Önceki durumun yedeği: ${previous}`);
    }
  },
  setup: {
    access: 'public',
    required: ['id'],
    asksPassword: true,
    run: async (_service, v, _id, _backups, { accounts, ask }) => {
      accounts.assertNotSetUp();
      const { id } = accounts.setUp(v.id!, await askTwice(ask, 'Parola'));
      return `İK hesabı açıldı: ${id}\nBundan sonra her komut giriş ister: leave login --id ${id}`;
    }
  },
  login: {
    access: 'public',
    required: ['id'],
    asksPassword: true,
    run: async (_service, v, _id, _backups, { accounts, ask }) => {
      const { id, role, temporary, session } = accounts.login(v.id!, await ask('Parola'));
      return `Giriş yapıldı: ${id} | ${role} | oturum bitişi: ${localTime(new Date(session.expiresAt))}`
        + (temporary ? '\nParolanız geçici. Önce değiştirin: leave account password' : '');
    }
  },
  logout: {
    access: 'public',
    required: [],
    run: (_service, _v, _id, _backups, { accounts }) => (accounts.logout() ? 'Çıkış yapıldı.' : 'Açık oturum yok.')
  },
  'account add': {
    access: 'accounts',
    required: ['id', 'role'],
    asksPassword: true,
    run: async (service, v, _id, _backups, { accounts, ask, account }) => {
      const role = parseRole(v.role!);
      const password = await askTwice(ask, 'Geçici parola');
      const added = accounts.addAccount(account!, v.id!, role, password, service.getEmployee(v.id!) !== undefined);
      return `Hesap açıldı.\n${describeAccount(added)}`;
    }
  },
  'account list': {
    access: 'accounts',
    required: [],
    run: (_service, _v, _id, _backups, { accounts, account }) => accounts.listAccounts(account!).map(describeAccount).join('\n')
  },
  'account reset': {
    access: 'accounts',
    required: ['id'],
    asksPassword: true,
    run: async (_service, v, _id, _backups, { accounts, ask, account }) =>
      `Parola sıfırlandı.\n${describeAccount(accounts.resetPassword(account!, v.id!, await askTwice(ask, 'Geçici parola')))}`
  },
  'account remove': {
    access: 'accounts',
    required: ['id'],
    run: (_service, v, _id, _backups, { accounts, account }) => `Hesap silindi: ${accounts.removeAccount(account!, v.id!).id}`
  },
  'account password': {
    access: 'password',
    required: [],
    asksPassword: true,
    run: async (_service, _v, _id, _backups, { accounts, ask, account }) => {
      const old = await ask('Eski parola');
      accounts.changePassword(account!, old, await askTwice(ask, 'Yeni parola'));
      return `Parola değiştirildi. Yeniden giriş yapın: leave login --id ${account!.id}`;
    }
  },
  'audit list': {
    access: 'audit',
    required: [],
    optional: ['start', 'end'],
    run: (service, v, _id, _backups, { audit, account }) =>
      listAudit(service, audit, account!, v.start, v.end).map(describeEntry).join('\n') || 'İşlem kaydı bulunamadı.'
  }
};

/** Yardımcı dosyaların yanında hesap dosyası yoktur; veri dosyası gibi açılırsa giriş atlanır, içerikleri ezilebilirdi. */
function assertDataFile(dataFile: string): void {
  const isSetUp = (file: string): boolean => new JsonAccountStore(file).load() !== undefined;
  // Windows harf büyüklüğünü ayırmaz; henüz olmayan dosyanın ve klasörün adı da yazıldığı gibi gelir.
  const owner = (file: string, suffix: string): string | undefined =>
    (file.toLowerCase().endsWith(suffix) ? file.slice(0, -suffix.length) : undefined);

  const folder = realPath(path.dirname(path.resolve(dataFile)));
  const backupOf = owner(folder, '.backups');
  if (backupOf !== undefined && isSetUp(backupOf)) {
    throw new ValidationError('Yedek dosyası veri dosyası olarak açılamaz. İK geri yükleyebilir: leave backup restore --id <yedek>');
  }
  const file = path.join(folder, path.basename(dataFile));
  const companionOf = owner(file, '.accounts.json') ?? owner(file, '.audit.jsonl');
  if (companionOf !== undefined && isSetUp(companionOf)) {
    throw new ValidationError('Hesap dosyası ve işlem kaydı veri dosyası olarak açılamaz.');
  }
}

async function execute(argv: string[], dataFile: string, sessionFile: string): Promise<string> {
  const name = ['request', 'employee', 'holiday', 'report', 'backup', 'account', 'audit'].includes(argv[0]) ? argv.slice(0, 2).join(' ') : argv[0] ?? '';
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!command) throw new ValidationError(`Bilinmeyen komut: ${name}. Kullanım için: leave --help`);

  const args = argv.slice(name.split(' ').length);
  const fromStdin = command.asksPassword === true && args.includes('--password-stdin');
  const { values: given, positionals } = parseOptions(fromStdin ? args.filter(a => a !== '--password-stdin') : args, command);

  assertDataFile(dataFile);
  const repository = new JsonLeaveRepository(dataFile);
  const audit = new JsonAuditLog(dataFile);
  const accounts = new AccountService(
    new JsonAccountStore(dataFile), new SessionFile(sessionFile), new ScryptHasher(), undefined, actor => recorderFor(audit, actor)
  );
  const { account, values } = identify(command.access, given, accounts, new LeaveService(repository));
  const service = new LeaveService(repository, account ? recorderFor(audit, account.id) : unrecorded);

  const missing = command.required.filter(o => !values[o]?.trim());
  if (missing.length) throw new ValidationError(`Eksik seçenek: ${missing.map(o => `--${o}`).join(', ')}`);
  if (command.asksPassword && positionals.length) {
    // Değer parola olabilir; hata günlüğüne düşmesin.
    throw new ValidationError('Beklenmeyen değer verildi; parola komut satırına yazılmaz.');
  }
  if (positionals.length !== (command.takesRequestId ? 1 : 0)) {
    throw new ValidationError(command.takesRequestId ? 'Tek bir talep kimliği verin.' : `Beklenmeyen değer: ${positionals.join(' ')}`);
  }
  const ask: AskPassword = command.asksPassword ? passwordReader(fromStdin) : () => Promise.reject(new Error('Bu komut parola sormaz.'));
  return command.run(service, values, positionals[0] ?? '', repository, { accounts, ask, audit, account });
}

/** Giriş yapan kişiyi bulur ve yetkisini denetler; kurulum yapılmadıysa veri komutları girişsiz çalışır. */
function identify(access: Access, given: Values, accounts: AccountService, service: LeaveService): { account?: Account; values: Values } {
  if (access === 'public') return { values: given };
  const needsSetUp = access === 'accounts' || access === 'password' || access === 'audit';
  if (!needsSetUp && !accounts.isSetUp()) return { values: given };
  const account = accounts.currentAccount();
  const identity = authorize(account, access, given, id => service.getEmployee(id)?.managerId);
  return { account, values: { ...given, ...identity } };
}

function parseOptions(args: string[], command: Command): { values: Values; positionals: string[] } {
  const names = [...command.required, ...(command.optional ?? [])];
  const options = Object.fromEntries(names.map(n => [n, { type: 'string' as const }]));
  // parseArgs "--balance -5" yazımındaki -5'i seçenek sanar; değeri seçeneğe bağla.
  const isOption = (arg = '') => arg.startsWith('--') && names.includes(arg.slice(2));
  const joined = args.flatMap((arg, i) => {
    if (/^-\d/.test(arg) && isOption(args[i - 1])) return [];
    return isOption(arg) && /^-\d/.test(args[i + 1] ?? '') ? [`${arg}=${args[i + 1]}`] : [arg];
  });
  try {
    const { values, positionals } = parseArgs({ args: joined, options, allowPositionals: true });
    return { values, positionals };
  } catch {
    throw new ValidationError(`Geçersiz seçenek. Bu komutun seçenekleri: ${names.map(n => `--${n} <değer>`).join(' ')}`);
  }
}

async function main(argv: string[]): Promise<number> {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP);
    return 0;
  }
  try {
    console.log(await execute(
      argv,
      realPath(process.env.LEAVE_DATA_FILE || path.resolve('.leave', 'data.json')),
      process.env.LEAVE_SESSION_FILE || path.join(os.homedir(), '.leave', 'session.json')
    ));
    return 0;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(e instanceof LeaveError ? `Hata: ${message}` : `Beklenmeyen hata: ${message}`);
    return 1;
  }
}

void main(process.argv.slice(2)).then(code => { process.exitCode = code; });

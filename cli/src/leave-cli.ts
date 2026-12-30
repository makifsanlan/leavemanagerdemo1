import * as path from 'node:path';
import { parseArgs } from 'node:util';
import type { Backup, BackupStore } from './application/leave-repository.ts';
import { LeaveService } from './application/leave-service.ts';
import { LEAVE_TYPES, LeaveError, NotFoundError, parseLeaveType, requestDays, ValidationError } from './domain/leave.ts';
import type { Employee, Holiday, LeaveRequest } from './domain/leave.ts';
import { JsonLeaveRepository } from './infrastructure/json-leave-repository.ts';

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

İzin türleri: ${LEAVE_TYPES.join(', ')}
Veri dosyası: .leave/data.json (LEAVE_DATA_FILE ile değiştirilebilir)`;

type Values = Record<string, string | undefined>;

interface Command {
  required: string[];
  optional?: string[];
  takesRequestId?: boolean;
  run: (service: LeaveService, values: Values, requestId: string, backups: BackupStore) => string;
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
  return `${id} | ${takenAt.toLocaleString('sv-SE')} | ${content}`;
}

// Number('1e2') ve Number('0x10') da sayı verir; yalnız rakam kabul edilir.
const parseBalance = (text: string): number => (/^\d+$/.test(text) ? Number(text) : NaN);

const COMMANDS: Record<string, Command> = {
  'employee add': {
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
    required: [],
    run: service => service.listEmployees().map(describeEmployee).join('\n') || 'Kayıtlı çalışan bulunamadı.'
  },
  'employee update': {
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
    required: ['id'],
    run: (service, v) => service.getBalanceHistory(v.id!)
      .map(c => `${c.changedAt} | ${c.previousBalance} → ${c.newBalance} gün | ${c.reason}`)
      .join('\n') || 'Bakiye değişikliği bulunamadı.'
  },
  'request create': {
    required: ['employee', 'start', 'end', 'type'],
    run: (service, v) => {
      const request = service.createLeaveRequest(v.employee!, v.start!, v.end!, parseLeaveType(v.type!));
      return `İzin talebi oluşturuldu.\n${describe(service, request)}`;
    }
  },
  'request list': {
    required: ['manager'],
    run: (service, v) => {
      return describe(service, ...service.getPendingRequests(v.manager)) || 'Bekleyen izin talebi bulunamadı.';
    }
  },
  'request approve': {
    required: ['manager'],
    takesRequestId: true,
    run: (service, v, id) => `İzin talebi onaylandı.\n${describe(service, service.approveRequest(id, v.manager!))}`
  },
  'request reject': {
    required: ['manager'],
    optional: ['reason'],
    takesRequestId: true,
    run: (service, v, id) => `İzin talebi reddedildi.\n${describe(service, service.rejectRequest(id, v.manager!, v.reason))}`
  },
  'request cancel': {
    required: ['employee'],
    takesRequestId: true,
    run: (service, v, id) => `İzin talebi iptal edildi.\n${describe(service, service.cancelRequest(id, v.employee!))}`
  },
  'request history': {
    required: ['employee'],
    run: (service, v) => describe(service, ...service.getEmployeeRequests(v.employee!)) || 'İzin talebi bulunamadı.'
  },
  'request revoke': {
    required: ['manager', 'reason'],
    takesRequestId: true,
    run: (service, v, id) => {
      const { request, balance } = service.revokeRequest(id, v.manager!, v.reason!);
      return `Onaylanmış izin iptal edildi, ${request.days} gün iade edildi.\n${describe(service, request)}\nYeni bakiye: ${balance} gün`;
    }
  },
  'holiday add': {
    required: ['date', 'name'],
    run: (service, v) => `Tatil eklendi.\n${describeHoliday(service.addHoliday(v.date!, v.name!))}`
  },
  'holiday list': {
    required: ['year'],
    run: (service, v) => service.listHolidays(v.year!).map(describeHoliday).join('\n')
  },
  'holiday remove': {
    required: ['date'],
    run: (service, v) => `Tatil silindi.\n${describeHoliday(service.removeHoliday(v.date!))}`
  },
  'report absences': {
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
    required: [],
    optional: ['manager'],
    run: (service, v) => service.listBalances(v.manager)
      .map(({ employee: e, pendingDays }) => `${e.id} | ${e.name} | ${e.leaveBalance} gün | bekleyen: ${pendingDays} gün`)
      .join('\n') || noEmployees(v.manager)
  },
  balance: {
    required: ['employee'],
    run: (service, v) => {
      const employee = service.getEmployee(v.employee!);
      if (!employee) throw new NotFoundError(`Çalışan bulunamadı: ${v.employee}`);
      return `${employee.name}: ${employee.leaveBalance} gün`;
    }
  },
  'backup list': {
    required: [],
    run: (_service, _v, _id, backups) => backups.listBackups().map(describeBackup).join('\n') || 'Yedek bulunamadı.'
  },
  'backup restore': {
    required: ['id'],
    run: (_service, v, _id, backups) => {
      const previous = backups.restoreBackup(v.id!);
      return `Yedek geri yüklendi: ${v.id}\n`
        + (previous === undefined ? 'Veri dosyası olmadığı için yeni yedek alınmadı.' : `Önceki durumun yedeği: ${previous}`);
    }
  }
};

function execute(argv: string[], dataFile: string): string {
  const name = ['request', 'employee', 'holiday', 'report', 'backup'].includes(argv[0]) ? argv.slice(0, 2).join(' ') : argv[0] ?? '';
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!command) throw new ValidationError(`Bilinmeyen komut: ${name}. Kullanım için: leave --help`);

  const { values, positionals } = parseOptions(argv.slice(name.split(' ').length), command);
  const missing = command.required.filter(o => !values[o]?.trim());
  if (missing.length) throw new ValidationError(`Eksik seçenek: ${missing.map(o => `--${o}`).join(', ')}`);
  if (positionals.length !== (command.takesRequestId ? 1 : 0)) {
    throw new ValidationError(command.takesRequestId ? 'Tek bir talep kimliği verin.' : `Beklenmeyen değer: ${positionals.join(' ')}`);
  }
  const repository = new JsonLeaveRepository(dataFile);
  return command.run(new LeaveService(repository), values, positionals[0] ?? '', repository);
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

function main(argv: string[]): number {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP);
    return 0;
  }
  try {
    console.log(execute(argv, process.env.LEAVE_DATA_FILE || path.resolve('.leave', 'data.json')));
    return 0;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(e instanceof LeaveError ? `Hata: ${message}` : `Beklenmeyen hata: ${message}`);
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));

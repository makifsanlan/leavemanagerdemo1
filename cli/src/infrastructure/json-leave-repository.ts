import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { initialLeaveData } from '../application/leave-repository.ts';
import type { LeaveData, LeaveRepository } from '../application/leave-repository.ts';
import { countLeaveDays, LEAVE_STATUSES, LEAVE_TYPES, LeaveError, validateHoliday, validateReason } from '../domain/leave.ts';

export class DataFileError extends LeaveError {}

export class JsonLeaveRepository implements LeaveRepository {
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  public load(): LeaveData {
    let bytes: Buffer;
    try {
      bytes = readFileSync(this.file);
    } catch (e) {
      if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return initialLeaveData();
      throw e;
    }
    const text = this.decode(bytes);
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
    if (!isLeaveData(data)) {
      throw new DataFileError(`Veri dosyası bozuk, değiştirilmedi: ${this.file}`);
    }
    return data;
  }

  /** Geçersiz baytları sessizce değiştirmez; yoksa sonraki kayıt harfleri kalıcı olarak bozardı. */
  private decode(bytes: Buffer): string {
    try {
      // ignoreBOM, BOM'u metinde bırakır: BOM'lu dosya bozuk JSON olarak reddedilir.
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      throw new DataFileError(`Veri dosyası UTF-8 değil, değiştirilmedi: ${this.file}. Dosyayı UTF-8 olarak kaydedin.`);
    }
  }

  public hasSavedData(): boolean {
    // existsSync erişim hatasında da false döner; o zaman var olan verinin üzerine yazılırdı.
    return statSync(this.file, { throwIfNoEntry: false }) !== undefined;
  }

  public save(data: LeaveData): void {
    mkdirSync(path.dirname(this.file), { recursive: true });
    // Yarım kalan bir yazma asıl dosyayı bozmasın diye önce geçici dosyaya yazılır.
    const temp = `${this.file}.${process.pid}.tmp`;
    try {
      writeFileSync(temp, `${JSON.stringify(data, null, 2)}\n`);
      renameSync(temp, this.file);
    } catch (e) {
      rmSync(temp, { force: true });
      throw e;
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// JSON'daki 1e999 Infinity olarak okunur ve null olarak yazılır; dosyayı bozmasın diye reddedilir.
function isBalance(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isLeaveData(value: unknown): value is LeaveData {
  return isRecord(value)
    && Array.isArray(value.employees)
    && value.employees.every(e => isRecord(e) && typeof e.id === 'string' && typeof e.name === 'string'
      && (e.managerId === undefined || typeof e.managerId === 'string')
      && isBalance(e.leaveBalance))
    && Array.isArray(value.requests)
    && value.requests.every(isLeaveRequest)
    && (value.balanceChanges === undefined
      || (Array.isArray(value.balanceChanges) && value.balanceChanges.every(isBalanceChange)))
    && (value.holidays === undefined || isHolidayList(value.holidays));
}

function isHolidayList(value: unknown): boolean {
  return Array.isArray(value)
    && value.every(isHoliday)
    && new Set(value.map(h => h.date)).size === value.length;
}

function isHoliday(value: unknown): boolean {
  if (!isRecord(value) || typeof value.date !== 'string' || typeof value.name !== 'string') return false;
  try {
    validateHoliday({ date: value.date, name: value.name });
    return true;
  } catch {
    return false;
  }
}

function isBalanceChange(value: unknown): boolean {
  return isRecord(value)
    && typeof value.employeeId === 'string'
    && isBalance(value.previousBalance)
    && isBalance(value.newBalance)
    && typeof value.reason === 'string'
    && typeof value.changedAt === 'string'
    && !Number.isNaN(Date.parse(value.changedAt));
}

function isLeaveRequest(value: unknown): boolean {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.employeeId === 'string'
    && LEAVE_TYPES.some(t => t === value.type)
    && LEAVE_STATUSES.some(s => s === value.status)
    && isDateRange(value.startDate, value.endDate)
    && hasValidSettlement(value);
}

/** Bakiyeye işlenen gün yalnız onaylanmış, nedeniyle birlikte yalnız yöneticinin iptal ettiği talepte bulunur. */
function hasValidSettlement(value: Record<string, unknown>): boolean {
  const { status, days, cancellationReason: reason } = value;
  if (reason === undefined) return days === undefined || (status === 'Tamamlandı' && isDeductedDays(value));
  return status === 'İptal Edildi' && isDeductedDays(value) && isStoredReason(reason);
}

/** Kayıtlı neden kırpılmıştır; kırpılmamış bir satır sonu çıktı satırını bölerdi. */
function isStoredReason(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    return validateReason(value) === value;
  } catch {
    return false;
  }
}

/** Tarih aralığı geçerli olan talepte düşülen gün, takvim gününden fazla olamaz. */
function isDeductedDays({ days, startDate, endDate }: Record<string, unknown>): boolean {
  return Number.isInteger(days) && Number(days) >= 1
    && Number(days) <= countLeaveDays(String(startDate), String(endDate));
}

function isDateRange(start: unknown, end: unknown): boolean {
  if (typeof start !== 'string' || typeof end !== 'string') return false;
  try {
    countLeaveDays(start, end);
    return true;
  } catch {
    return false;
  }
}

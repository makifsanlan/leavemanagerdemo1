import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { initialLeaveData } from '../application/leave-repository.ts';
import type { Backup, BackupStore, LeaveData, LeaveRepository } from '../application/leave-repository.ts';
import { countLeaveDays, LEAVE_STATUSES, LEAVE_TYPES, LeaveError, NotFoundError, validateHoliday, validateReason } from '../domain/leave.ts';

export class DataFileError extends LeaveError {}
export class BackupError extends LeaveError {}

const MAX_BACKUPS = 20;

export class JsonLeaveRepository implements LeaveRepository, BackupStore {
  private readonly file: string;
  private readonly backupDir: string;

  constructor(file: string) {
    this.file = file;
    this.backupDir = `${file}.backups`;
  }

  public load(): LeaveData {
    const bytes = readIfExists(this.file);
    return bytes === undefined ? initialLeaveData() : this.parse(bytes);
  }

  private parse(bytes: Buffer): LeaveData {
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
    this.replaceFile(`${JSON.stringify(data, null, 2)}\n`);
  }

  public listBackups(): Backup[] {
    return this.backupIds().reverse().map(id => {
      const takenAt = backupTime(id);
      try {
        const { employees, requests } = this.parse(readFileSync(this.backupPath(id)));
        return { id, takenAt, counts: { employees: employees.length, requests: requests.length } };
      } catch {
        return { id, takenAt };
      }
    });
  }

  public restoreBackup(id: string): string | undefined {
    // Yalnız listedeki kimlik kabul edilir; klasör dışını gösteren bir yol dosyaya hiç ulaşmaz.
    if (!this.backupIds().includes(id)) throw new NotFoundError(`Yedek bulunamadı: ${id}`);
    // İçerik önce belleğe alınır: seçilen yedek en eskisiyse kayıttan sonra silinir.
    let bytes: Buffer;
    try {
      bytes = readFileSync(this.backupPath(id));
    } catch (e) {
      // Kilitli dosya sağlam olabilir; "bozuk" demek kullanıcıyı gereksiz yere daha eskisine döndürürdü.
      throw new BackupError(`Yedek okunamadı, geri yüklenmedi: ${id} (${e instanceof Error ? e.message : String(e)})`);
    }
    try {
      this.parse(bytes);
    } catch {
      throw new BackupError(`Yedek bozuk, geri yüklenmedi: ${id}`);
    }
    return this.replaceFile(bytes);
  }

  /** Var olan dosyayı yedekleyip yenisini yazar; yedeğin kimliğini, dosya yoksa undefined döndürür. */
  private replaceFile(content: string | Buffer): string | undefined {
    mkdirSync(path.dirname(this.file), { recursive: true });
    const backup = this.backUp();
    try {
      writeAtomically(this.file, content);
    } catch (e) {
      if (backup !== undefined) rmSync(this.backupPath(backup), { force: true });
      throw e;
    }
    this.pruneBackups();
    return backup;
  }

  private backUp(): string | undefined {
    try {
      const bytes = readIfExists(this.file);
      if (bytes === undefined) return undefined;
      mkdirSync(this.backupDir, { recursive: true });
      // Aynı anda alınan ya da saat geri alındıktan sonraki yedek de en yeni sayılmalıdır.
      const newest = this.backupIds().at(-1);
      const time = Math.max(Date.now(), newest === undefined ? 0 : backupTime(newest).getTime() + 1);
      const id = new Date(time).toISOString().replace(/[-:.]/g, '');
      writeAtomically(this.backupPath(id), bytes);
      return id;
    } catch (e) {
      throw new BackupError(`Yedek alınamadı, veri değiştirilmedi: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private pruneBackups(): void {
    // Veri yazıldı; silinemeyen eski yedek komutu başarısız göstermez, sonraki kayıtta yeniden denenir.
    let old: string[];
    try {
      old = this.backupIds().slice(0, -MAX_BACKUPS);
    } catch {
      return;
    }
    for (const id of old) {
      try {
        rmSync(this.backupPath(id), { force: true });
      } catch {
        // Biri silinemese de ötekiler silinir.
      }
    }
  }

  /** Eskiden yeniye; klasördeki başka dosyalar atlanır. */
  private backupIds(): string[] {
    let names: string[];
    try {
      names = readdirSync(this.backupDir);
    } catch (e) {
      if (isMissing(e)) return [];
      throw e;
    }
    return names
      .filter(n => /^\d{8}T\d{9}Z\.json$/.test(n))
      .map(n => n.slice(0, -'.json'.length))
      .filter(id => !Number.isNaN(backupTime(id).getTime()))
      .sort();
  }

  private backupPath(id: string): string {
    return path.join(this.backupDir, `${id}.json`);
  }
}

/** Kimlik, UTC zamanın ayraçsız yazımıdır: 20261230T101502123Z. */
function backupTime(id: string): Date {
  return new Date(id.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(\d{3})Z$/, '$1-$2-$3T$4:$5:$6.$7Z'));
}

function isMissing(e: unknown): boolean {
  return e instanceof Error && 'code' in e && e.code === 'ENOENT';
}

function readIfExists(file: string): Buffer | undefined {
  try {
    return readFileSync(file);
  } catch (e) {
    if (isMissing(e)) return undefined;
    throw e;
  }
}

/** Yarım kalan bir yazma asıl dosyayı bozmasın diye önce geçici dosyaya yazılır. */
function writeAtomically(file: string, content: string | Buffer): void {
  const temp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temp, content);
    renameSync(temp, file);
  } catch (e) {
    rmSync(temp, { force: true });
    throw e;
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

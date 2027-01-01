import { appendFileSync, mkdirSync, rmSync, truncateSync } from 'node:fs';
import * as path from 'node:path';
import type { AuditLog } from '../application/audit-recorder.ts';
import { AUDIT_ACTIONS } from '../domain/audit.ts';
import type { AuditEntry } from '../domain/audit.ts';
import { LeaveError } from '../domain/leave.ts';
import { readIfExists, writeAtomically } from './files.ts';

export class AuditFileError extends LeaveError {}

/** Satır başına bir kayıt. Veri dosyasından ayrıdır: yedekten dönmek kaydı geri almaz. */
export class JsonAuditLog implements AuditLog {
  private readonly file: string;

  constructor(dataFile: string) {
    this.file = `${dataFile}.audit.jsonl`;
  }

  public load(): AuditEntry[] {
    return this.parse(this.read());
  }

  public append(entry: AuditEntry): void {
    const before = this.read();
    this.parse(before);
    try {
      mkdirSync(path.dirname(this.file), { recursive: true });
      appendFileSync(this.file, `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    } catch (e) {
      this.undoPartialAppend(before);
      throw new AuditFileError(`İşlem kaydı yazılamadı, değişiklik yapılmadı: ${this.file} (${messageOf(e)})`);
    }
  }

  public remove(id: string): void {
    const text = (this.read() ?? Buffer.alloc(0)).toString('utf8');
    const lines = text.split('\n').slice(0, -1);
    const kept = lines.filter(line => (JSON.parse(line) as AuditEntry).id !== id);
    if (kept.length === lines.length) return;
    const content = kept.map(line => `${line}\n`).join('');
    if (!content) rmSync(this.file, { force: true });
    // Sondaki satır kesilir; araya başka bir komutun kaydı girdiyse yalnız bu satır çıkarılır.
    else if (text.startsWith(content)) truncateSync(this.file, Buffer.byteLength(content));
    else writeAtomically(this.file, content, 0o600);
  }

  /** Disk dolunca yarım kalan satır, sonraki bütün işlemleri durdururdu. */
  private undoPartialAppend(before: Buffer | undefined): void {
    try {
      const after = readIfExists(this.file);
      if (after === undefined || after.length === (before?.length ?? 0)) return;
      if (before === undefined) rmSync(this.file, { force: true });
      else truncateSync(this.file, before.length);
    } catch {
      // Yazma hatası bildirilecek; yarım satır kalırsa sonraki komut dosyanın bozuk olduğunu söyler.
    }
  }

  private read(): Buffer | undefined {
    try {
      return readIfExists(this.file);
    } catch (e) {
      throw new AuditFileError(`İşlem kaydı okunamadı: ${this.file} (${messageOf(e)})`);
    }
  }

  private parse(bytes: Buffer | undefined): AuditEntry[] {
    if (bytes === undefined) return [];
    try {
      const lines = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes).split('\n');
      if (lines.length > 1 && lines.pop() === '') {
        const entries: unknown[] = lines.map(line => JSON.parse(line));
        if (entries.every(isAuditEntry)) return entries;
      }
    } catch {
      // Aşağıda bildirilir.
    }
    throw new AuditFileError(`İşlem kaydı bozuk, değiştirilmedi: ${this.file}`);
  }
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isOptionalText = (value: unknown): boolean => value === undefined || typeof value === 'string';

function isAuditEntry(value: unknown): value is AuditEntry {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.at === 'string' && !Number.isNaN(Date.parse(value.at))
    && typeof value.actor === 'string'
    && AUDIT_ACTIONS.some(a => a === value.action)
    && isOptionalText(value.subject) && isOptionalText(value.requestId) && isOptionalText(value.target)
    && (value.balance === undefined
      || (isRecord(value.balance) && typeof value.balance.from === 'number' && typeof value.balance.to === 'number'))
    && (value.manager === undefined
      || (isRecord(value.manager) && isOptionalText(value.manager.from) && typeof value.manager.to === 'string'));
}

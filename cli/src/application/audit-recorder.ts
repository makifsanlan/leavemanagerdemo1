import { randomUUID } from 'node:crypto';
import type { AuditEntry, AuditEvent } from '../domain/audit.ts';

export interface AuditLog {
  /** Eskiden yeniye; dosya bozuksa hata verir. */
  load(): AuditEntry[];
  /** Mevcut kayıt bozuksa eklemez, hata verir. */
  append(entry: AuditEntry): void;
  /** Yalnız yapılamayan işlemin az önce eklenen kaydı için. */
  remove(id: string): void;
}

/** Değişikliği kaydıyla birlikte yapar: write hata verirse kayıt da kalmaz. */
export type Recorder = <T>(event: AuditEvent, write: () => T) => T;

/** Kurulum yapılmadıysa işlemi yapan bilinmez, kayıt tutulmaz. */
export const unrecorded: Recorder = (_event, write) => write();

export function recorderFor(log: AuditLog, actor: string, now: () => number = Date.now): Recorder {
  return (event, write) => {
    const entry: AuditEntry = { id: randomUUID(), at: new Date(now()).toISOString(), actor, ...event };
    // Kayıt önce yazılır: ani kapanmada kayıtsız değişiklik kalmaz.
    log.append(entry);
    try {
      return write();
    } catch (e) {
      try {
        log.remove(entry.id);
      } catch {
        // Asıl hata gösterilir; kaydın kalması, hatanın gizlenmesinden iyidir.
      }
      throw e;
    }
  };
}

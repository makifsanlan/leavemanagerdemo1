import type { Account } from './account.ts';

export const AUDIT_ACTIONS = [
  'talep açıldı', 'talep onaylandı', 'talep reddedildi', 'talep iptal edildi', 'onaylanmış izin iptal edildi',
  'çalışan eklendi', 'çalışan güncellendi',
  'tatil eklendi', 'tatil silindi', 'yedekten dönüldü',
  'kurulum yapıldı', 'hesap açıldı', 'parola sıfırlandı', 'hesap silindi', 'parola değiştirildi'
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Parola, özet ve ret/iptal/bakiye nedenleri buraya yazılmaz. */
export interface AuditEvent {
  action: AuditAction;
  /** İlgili çalışanın veya hesabın kimliği. */
  subject?: string;
  requestId?: string;
  /** Tatilin tarihi veya dönülen yedeğin kimliği; bu işlemler herkesi ilgilendirir. */
  target?: string;
  balance?: { from: number; to: number };
  manager?: { from?: string; to: string };
}

export interface AuditEntry extends AuditEvent {
  id: string;
  at: string; // ISO zaman damgası, UTC
  actor: string;
}

/** İK hepsini, Yönetici ekibini de, Çalışan yalnız kendini ilgilendirenleri görür. */
export function canSee(
  viewer: Pick<Account, 'id' | 'role'>,
  entry: AuditEntry,
  managerOf: (employeeId: string) => string | undefined
): boolean {
  if (viewer.role === 'İK' || entry.target !== undefined) return true;
  if (entry.actor === viewer.id || entry.subject === viewer.id) return true;
  return viewer.role === 'Yönetici'
    && ((entry.subject !== undefined && managerOf(entry.subject) === viewer.id)
      || entry.manager?.from === viewer.id || entry.manager?.to === viewer.id);
}

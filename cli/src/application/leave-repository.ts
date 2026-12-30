import type { BalanceChange, Employee, Holiday, LeaveRequest } from '../domain/leave.ts';

export interface LeaveData {
  employees: Employee[];
  requests: LeaveRequest[];
  /** Eskiden yeniye; önceki sürümlerin dosyalarında bulunmaz. */
  balanceChanges?: BalanceChange[];
  /** Komutla eklenen tatiller; sabit tatiller burada tutulmaz. */
  holidays?: Holiday[];
}

/** Veri bütün olarak yazılır: bakiye ile talep durumu birbirinden ayrı düşemez. */
export interface LeaveRepository {
  load(): LeaveData;
  save(data: LeaveData): void;
  /** Daha önce veri kaydedildi mi; false iken load örnek veriyi döndürür. */
  hasSavedData(): boolean;
}

export interface Backup {
  id: string;
  takenAt: Date;
  /** Yedek okunamıyorsa bulunmaz. */
  counts?: { employees: number; requests: number };
}

/** Yedekler her kayıttan önce kendiliğinden alınır. */
export interface BackupStore {
  /** En yeniden eskiye. */
  listBackups(): Backup[];
  /** Verinin tamamını yedekteki haline döndürür; önceki durumun yedeğinin kimliğini verir, veri yoksa undefined. */
  restoreBackup(id: string): string | undefined;
}

/** Henüz veri yokken kullanılan örnek başlangıç verisi. */
export function initialLeaveData(): LeaveData {
  return {
    employees: [
      { id: 'emp-1', name: 'Ahmet Yılmaz', email: 'ahmet@example.com', leaveBalance: 15, managerId: 'mgr-1' }
    ],
    requests: []
  };
}

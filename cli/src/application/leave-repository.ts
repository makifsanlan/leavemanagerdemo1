import type { Employee, LeaveRequest } from '../domain/leave.ts';

export interface LeaveData {
  employees: Employee[];
  requests: LeaveRequest[];
}

/** Veri bütün olarak yazılır: bakiye ile talep durumu birbirinden ayrı düşemez. */
export interface LeaveRepository {
  load(): LeaveData;
  save(data: LeaveData): void;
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

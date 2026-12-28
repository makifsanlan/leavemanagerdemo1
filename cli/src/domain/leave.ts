export const LEAVE_STATUSES = ['Taslak', 'Beklemede', 'Onaylandı', 'Reddedildi', 'Tamamlandı'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

export const LEAVE_TYPES = ['Yıllık İzin', 'Hastalık İzni', 'Mazeret İzni', 'Diğer'] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export interface LeaveRequest {
  id: string;
  employeeId: string;
  startDate: string; // ISO tarih formatı (YYYY-MM-DD)
  endDate: string;   // ISO tarih formatı (YYYY-MM-DD)
  type: LeaveType;
  status: LeaveStatus;
  createdAt: string;
  updatedAt?: string;
  managerId?: string;
  rejectionReason?: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  leaveBalance: number;
  managerId?: string;
}

/** Kullanıcıya olduğu gibi gösterilebilen, beklenen hatalar. */
export class LeaveError extends Error {}
export class ValidationError extends LeaveError {}
export class NotFoundError extends LeaveError {}
export class InsufficientBalanceError extends LeaveError {}
export class UnauthorizedError extends LeaveError {}
export class InvalidStateError extends LeaveError {}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value: string): number {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  // Geri çevirme, 2026-02-30 gibi takvimde olmayan günleri yakalar.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(`Geçersiz tarih: ${value} (beklenen biçim: YYYY-AA-GG).`);
  }
  return time;
}

/** Takvim günü sayısı; başlangıç ve bitiş dahil. */
export function countLeaveDays(startDate: string, endDate: string): number {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (end < start) {
    throw new ValidationError(`Bitiş tarihi (${endDate}) başlangıç tarihinden (${startDate}) önce olamaz.`);
  }
  return (end - start) / DAY_MS + 1;
}

export function parseLeaveType(value: string): LeaveType {
  const type = LEAVE_TYPES.find(t => t === value);
  if (!type) {
    throw new ValidationError(`Geçersiz izin türü: ${value}. Geçerli türler: ${LEAVE_TYPES.join(', ')}.`);
  }
  return type;
}

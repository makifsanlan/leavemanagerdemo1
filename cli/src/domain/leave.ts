export const LEAVE_STATUSES = ['Taslak', 'Beklemede', 'Onaylandı', 'Reddedildi', 'Tamamlandı', 'İptal Edildi'] as const;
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
  days?: number; // bakiyeden düşülen, yönetici iptalinde iade edilen gün; 0007'den önce onaylananlarda yoktur
  cancellationReason?: string; // yalnız yöneticinin iptal ettiği onaylanmış izinde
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

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isLine = (text: string): boolean => text.trim() !== '' && !/\p{Cc}/u.test(text.trim());

/** Yalnız verilen alanları denetler ve kayda hazır biçimde döndürür. */
function validateFields<T extends Partial<Employee>>(input: T): T {
  if (input.id !== undefined && !ID_PATTERN.test(input.id)) {
    throw new ValidationError(`Geçersiz çalışan kimliği: ${input.id} (yalnız harf, rakam, - ve _).`);
  }
  if (input.name !== undefined && !isLine(input.name)) {
    throw new ValidationError('Geçersiz ad: boş olamaz, satır sonu gibi denetim karakterleri içeremez.');
  }
  if (input.email !== undefined && !EMAIL_PATTERN.test(input.email)) {
    throw new ValidationError(`Geçersiz e-posta: ${input.email}`);
  }
  if (input.leaveBalance !== undefined && (!Number.isSafeInteger(input.leaveBalance) || input.leaveBalance < 0)) {
    throw new ValidationError('Geçersiz bakiye: sıfır veya pozitif tam sayı olmalıdır.');
  }
  if (input.managerId !== undefined && !ID_PATTERN.test(input.managerId)) {
    throw new ValidationError(`Geçersiz yönetici kimliği: ${input.managerId} (yalnız harf, rakam, - ve _).`);
  }
  return input.name === undefined ? input : { ...input, name: input.name.trim() };
}

function assertNotOwnManager(id: string, managerId: string | undefined): void {
  if (managerId === id) throw new ValidationError(`Çalışan kendi yöneticisi olamaz: ${id}`);
}

/** Kayda hazır çalışanı döndürür; geçersiz alanda hata verir. */
export function validateEmployee(input: Required<Employee>): Required<Employee> {
  const employee = validateFields(input);
  assertNotOwnManager(employee.id, employee.managerId);
  return employee;
}

/** Verilmeyen alan değişmez; kimlik değiştirilemez. */
export type EmployeeUpdate = Partial<Omit<Employee, 'id'>>;

export function validateEmployeeUpdate(id: string, input: EmployeeUpdate): EmployeeUpdate {
  if (Object.values(input).every(v => v === undefined)) {
    throw new ValidationError('Güncellenecek en az bir alan verin.');
  }
  assertNotOwnManager(id, input.managerId);
  return validateFields(input);
}

/** Bakiyenin elle değiştirilmesinin kaydı. */
export interface BalanceChange {
  employeeId: string;
  previousBalance: number;
  newBalance: number;
  reason: string;
  changedAt: string; // ISO zaman damgası, UTC
}

export function validateReason(reason: string): string {
  if (!isLine(reason)) {
    throw new ValidationError('Geçersiz neden: boş olamaz, satır sonu gibi denetim karakterleri içeremez.');
  }
  return reason.trim();
}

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

/** Tarihi değişen veya iş yerine özel, komutla eklenen tatil. */
export interface Holiday {
  date: string; // ISO tarih formatı (YYYY-MM-DD)
  name: string;
}

const FIXED_HOLIDAYS: Record<string, string> = {
  '01-01': 'Yılbaşı',
  '04-23': 'Ulusal Egemenlik ve Çocuk Bayramı',
  '05-01': 'Emek ve Dayanışma Günü',
  '05-19': 'Atatürk’ü Anma, Gençlik ve Spor Bayramı',
  '07-15': 'Demokrasi ve Milli Birlik Günü',
  '08-30': 'Zafer Bayramı',
  '10-29': 'Cumhuriyet Bayramı'
};

/** Sabit tatilse adı. */
export function fixedHolidayName(date: string): string | undefined {
  return FIXED_HOLIDAYS[date.slice(5)];
}

export function fixedHolidays(year: string): Holiday[] {
  if (!/^\d{4}$/.test(year)) throw new ValidationError(`Geçersiz yıl: ${year} (beklenen biçim: YYYY).`);
  return Object.entries(FIXED_HOLIDAYS).map(([day, name]) => ({ date: `${year}-${day}`, name }));
}

export function assertDate(date: string): void {
  parseDate(date);
}

/** Kayda hazır tatili döndürür; geçersiz alanda hata verir. */
export function validateHoliday(input: Holiday): Holiday {
  assertDate(input.date);
  if (!isLine(input.name)) {
    throw new ValidationError('Geçersiz tatil adı: boş olamaz, satır sonu gibi denetim karakterleri içeremez.');
  }
  return { date: input.date, name: input.name.trim() };
}

/** Cumartesi, pazar, sabit ve eklenmiş tatiller dışındaki günler; başlangıç ve bitiş dahil. */
export function countWorkingDays(startDate: string, endDate: string, holidays: Holiday[]): number {
  const start = parseDate(startDate);
  const length = countLeaveDays(startDate, endDate);
  const added = new Set(holidays.map(h => h.date));
  let days = 0;
  for (let i = 0; i < length; i++) {
    const day = new Date(start + i * DAY_MS);
    if (day.getUTCDay() === 0 || day.getUTCDay() === 6) continue;
    const date = day.toISOString().slice(0, 10);
    if (fixedHolidayName(date) === undefined && !added.has(date)) days++;
  }
  return days;
}

/** Talebin gün sayısı: bakiyeye işlendiyse kayıtlı gün, değilse bugünkü tatil listesine göre iş günü. */
export function requestDays(request: LeaveRequest, holidays: Holiday[]): number {
  if (request.days !== undefined) return request.days;
  // 0007'den önce takvim günü düşülüyordu.
  if (request.status === 'Tamamlandı') return countLeaveDays(request.startDate, request.endDate);
  return countWorkingDays(request.startDate, request.endDate, holidays);
}

export function parseLeaveType(value: string): LeaveType {
  const type = LEAVE_TYPES.find(t => t === value);
  if (!type) {
    throw new ValidationError(`Geçersiz izin türü: ${value}. Geçerli türler: ${LEAVE_TYPES.join(', ')}.`);
  }
  return type;
}

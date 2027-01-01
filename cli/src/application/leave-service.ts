import { randomUUID } from 'node:crypto';
import {
  assertDate,
  countLeaveDays,
  countWorkingDays,
  fixedHolidayName,
  fixedHolidays,
  InsufficientBalanceError,
  InvalidStateError,
  NotFoundError,
  requestDays,
  UnauthorizedError,
  validateEmployee,
  validateEmployeeUpdate,
  validateHoliday,
  validateReason,
  ValidationError
} from '../domain/leave.ts';
import type { BalanceChange, Employee, EmployeeUpdate, Holiday, LeaveRequest, LeaveType } from '../domain/leave.ts';
import type { AuditEvent } from '../domain/audit.ts';
import { unrecorded } from './audit-recorder.ts';
import type { Recorder } from './audit-recorder.ts';
import type { LeaveData, LeaveRepository } from './leave-repository.ts';

export interface Absence {
  employee: Employee;
  request: LeaveRequest;
  /** İznin tamamı için bakiyeden düşülen gün. */
  days: number;
}

export interface BalanceSummary {
  employee: Employee;
  /** Bekleyen taleplerin iş günü toplamı; bakiyeden henüz düşülmemiştir. */
  pendingDays: number;
}

export class LeaveService {
  private readonly repository: LeaveRepository;
  private readonly record: Recorder;

  constructor(repository: LeaveRepository, record: Recorder = unrecorded) {
    this.repository = repository;
    this.record = record;
  }

  /** Veriyi yazan tek yer: her değişiklik işlem kaydıyla birlikte yapılır. */
  private save(data: LeaveData, event: AuditEvent): void {
    this.record(event, () => this.repository.save(data));
  }

  public getEmployee(id: string): Employee | undefined {
    return this.repository.load().employees.find(e => e.id === id);
  }

  public listEmployees(): Employee[] {
    return this.repository.load().employees;
  }

  /** Örnek çalışan gerçek verinin arasına kaydedilmesin diye veri yokken boş başlar. */
  private loadWithoutSample(): LeaveData {
    return this.repository.hasSavedData() ? this.repository.load() : { employees: [], requests: [] };
  }

  /** Yeni çalışan ekler; veri yokken eklenen ilk çalışan örnek çalışanın yerine geçer. */
  public registerEmployee(input: Required<Employee>): Employee {
    const employee = validateEmployee(input);
    const data = this.loadWithoutSample();
    if (data.employees.some(e => e.id === employee.id)) {
      throw new ValidationError(`Bu kimlik zaten kayıtlı: ${employee.id}`);
    }
    data.employees.push(employee);
    this.save(data, { action: 'çalışan eklendi', subject: employee.id, manager: { to: employee.managerId } });
    return employee;
  }

  /** Verilen alanları tek yazmada uygular; yönetici değişirse bekleyen talepler yenisine geçer. */
  public updateEmployee(id: string, input: EmployeeUpdate, reason?: string): { employee: Employee; transferred: number } {
    const data = this.repository.load();
    const employee = findEmployee(data, id);
    const { name, email, managerId, leaveBalance } = validateEmployeeUpdate(id, input);

    const event: AuditEvent = { action: 'çalışan güncellendi', subject: id };

    if (leaveBalance !== undefined) {
      if (reason === undefined) throw new ValidationError('Bakiye değişikliği için neden verin.');
      if (leaveBalance === employee.leaveBalance) {
        throw new ValidationError(`Bakiye zaten ${leaveBalance} gün.`);
      }
      const change: BalanceChange = {
        employeeId: id,
        previousBalance: employee.leaveBalance,
        newBalance: leaveBalance,
        reason: validateReason(reason),
        changedAt: new Date().toISOString()
      };
      data.balanceChanges = [...(data.balanceChanges ?? []), change];
      event.balance = { from: employee.leaveBalance, to: leaveBalance };
      employee.leaveBalance = leaveBalance;
    } else if (reason !== undefined) {
      throw new ValidationError('Neden yalnız bakiye değişikliğiyle birlikte verilir.');
    }

    if (name !== undefined) employee.name = name;
    if (email !== undefined) employee.email = email;
    let transferred = 0;
    if (managerId !== undefined) {
      if (managerId !== employee.managerId) event.manager = { from: employee.managerId, to: managerId };
      employee.managerId = managerId;
      for (const request of data.requests) {
        if (request.employeeId === id && request.status === 'Beklemede' && request.managerId !== managerId) {
          request.managerId = managerId;
          transferred++;
        }
      }
    }
    this.save(data, event);
    return { employee, transferred };
  }

  /** Elle yapılan bakiye değişiklikleri, eskiden yeniye. */
  public getBalanceHistory(id: string): BalanceChange[] {
    const data = this.repository.load();
    findEmployee(data, id);
    return (data.balanceChanges ?? []).filter(c => c.employeeId === id);
  }

  /** Doğrulamadan ekler veya üzerine yazar; yeni kayıt için registerEmployee kullanın. */
  public addEmployee(employee: Employee): void {
    const data = this.repository.load();
    data.employees = [...data.employees.filter(e => e.id !== employee.id), employee];
    this.save(data, { action: 'çalışan eklendi', subject: employee.id });
  }

  public createLeaveRequest(
    employeeId: string,
    startDate: string,
    endDate: string,
    type: LeaveType
  ): LeaveRequest {
    const data = this.repository.load();
    const employee = findEmployee(data, employeeId);
    const days = countWorkingDays(startDate, endDate, data.holidays ?? []);
    assertHasWorkingDay(days, startDate, endDate);
    assertNoOverlap(data, employeeId, startDate, endDate);
    assertBalance(employee, days);

    const request: LeaveRequest = {
      id: `leave-${randomUUID()}`,
      employeeId,
      startDate,
      endDate,
      type,
      status: 'Beklemede',
      createdAt: new Date().toISOString(),
      managerId: employee.managerId
    };
    data.requests.push(request);
    this.save(data, { action: 'talep açıldı', subject: employeeId, requestId: request.id });
    return request;
  }

  public getPendingRequests(managerId?: string): LeaveRequest[] {
    return this.getAllRequests().filter(
      r => r.status === 'Beklemede' && (managerId === undefined || r.managerId === managerId)
    );
  }

  public getAllRequests(): LeaveRequest[] {
    return this.repository.load().requests;
  }

  /** Çalışanın her durumdaki talepleri, açılış sırasıyla. */
  public getEmployeeRequests(employeeId: string): LeaveRequest[] {
    const data = this.repository.load();
    findEmployee(data, employeeId);
    return data.requests.filter(r => r.employeeId === employeeId);
  }

  /** Talebi yalnız sahibi, yalnız beklemedeyken geri çekebilir; bakiye onayda düştüğü için değişmez. */
  public cancelRequest(requestId: string, employeeId: string): LeaveRequest {
    const data = this.repository.load();
    const request = findRequest(data, requestId);
    if (request.employeeId !== employeeId) {
      throw new UnauthorizedError(`Yetkisiz işlem: ${employeeId} bu talebin sahibi değil.`);
    }
    assertPending(request, 'iptal edilebilir');

    request.status = 'İptal Edildi';
    request.updatedAt = new Date().toISOString();
    this.save(data, { action: 'talep iptal edildi', subject: request.employeeId, requestId });
    return request;
  }

  public approveRequest(requestId: string, managerId: string): LeaveRequest {
    const data = this.repository.load();
    const request = findDecidable(data, requestId, managerId, 'onaylanabilir');
    const employee = findEmployee(data, request.employeeId);
    const days = countWorkingDays(request.startDate, request.endDate, data.holidays ?? []);
    // Talep açıldıktan sonra eklenen tatil iş günü bırakmamış olabilir.
    assertHasWorkingDay(days, request.startDate, request.endDate);
    // Talep açıldıktan sonra başka bir onay bakiyeyi düşürmüş olabilir.
    assertBalance(employee, days);

    employee.leaveBalance -= days;
    request.days = days;
    request.status = 'Tamamlandı';
    request.updatedAt = new Date().toISOString();
    this.save(data, { action: 'talep onaylandı', subject: request.employeeId, requestId });
    return request;
  }

  public rejectRequest(requestId: string, managerId: string, reason?: string): LeaveRequest {
    const data = this.repository.load();
    const request = findDecidable(data, requestId, managerId, 'reddedilebilir');

    request.status = 'Reddedildi';
    request.rejectionReason = reason;
    request.updatedAt = new Date().toISOString();
    this.save(data, { action: 'talep reddedildi', subject: request.employeeId, requestId });
    return request;
  }

  /** Onaylanmış izni yalnız yöneticisi geri alabilir; onayda düşülen gün bakiyeye bir kez iade edilir. */
  public revokeRequest(requestId: string, managerId: string, reason: string): { request: LeaveRequest; balance: number } {
    const data = this.repository.load();
    const request = findManaged(data, requestId, managerId);
    if (request.status !== 'Tamamlandı') {
      throw new InvalidStateError(`Sadece onaylanmış izinler geri alınabilir. Mevcut durum: ${request.status}`);
    }
    const cancellationReason = validateReason(reason);
    const employee = findEmployee(data, request.employeeId);
    const days = requestDays(request, data.holidays ?? []);

    employee.leaveBalance += days;
    request.days = days;
    request.cancellationReason = cancellationReason;
    request.status = 'İptal Edildi';
    request.updatedAt = new Date().toISOString();
    this.save(data, { action: 'onaylanmış izin iptal edildi', subject: request.employeeId, requestId });
    return { request, balance: employee.leaveBalance };
  }

  /** Aralıkla kesişen onaylanmış izinler, başlangıç tarihine göre; yönetici verilirse yalnız ekibininkiler. */
  public listAbsences(startDate: string, endDate: string, managerId?: string): Absence[] {
    countLeaveDays(startDate, endDate); // geçersiz aralıkta hata verir
    const data = this.repository.load();
    const team = new Map(teamOf(data, managerId).map(e => [e.id, e]));
    return data.requests
      .filter(r => r.status === 'Tamamlandı' && overlaps(r, startDate, endDate))
      .flatMap(request => {
        const employee = team.get(request.employeeId);
        return employee ? [{ employee, request, days: requestDays(request, data.holidays ?? []) }] : [];
      })
      .sort((a, b) => a.request.startDate.localeCompare(b.request.startDate));
  }

  /** Çalışanların bakiyesi ve bekleyen günleri; yönetici verilirse yalnız ekibi. */
  public listBalances(managerId?: string): BalanceSummary[] {
    const data = this.repository.load();
    return teamOf(data, managerId).map(employee => ({
      employee,
      pendingDays: data.requests
        .filter(r => r.employeeId === employee.id && r.status === 'Beklemede')
        .reduce((sum, r) => sum + requestDays(r, data.holidays ?? []), 0)
    }));
  }

  /** Komutla eklenen tatiller; sabit olanlar dahil değildir. */
  public getAddedHolidays(): Holiday[] {
    return this.repository.load().holidays ?? [];
  }

  /** O yılın sabit ve eklenen tatilleri, tarih sırasıyla. */
  public listHolidays(year: string): Holiday[] {
    const added = this.getAddedHolidays().filter(h => h.date.startsWith(`${year}-`));
    return [...fixedHolidays(year), ...added].sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  /** Bekleyen taleplerin gün sayısını değiştirir; onaylanmış talepler ve bakiyeler aynı kalır. */
  public addHoliday(date: string, name: string): Holiday {
    const holiday = validateHoliday({ date, name });
    const data = this.loadWithoutSample();
    const existing = fixedHolidayName(date) ?? data.holidays?.find(h => h.date === date)?.name;
    if (existing !== undefined) throw new ValidationError(`Bu gün zaten tatil: ${date} (${existing}).`);
    data.holidays = [...(data.holidays ?? []), holiday];
    this.save(data, { action: 'tatil eklendi', target: date });
    return holiday;
  }

  public removeHoliday(date: string): Holiday {
    assertDate(date);
    const fixed = fixedHolidayName(date);
    if (fixed !== undefined) throw new ValidationError(`Sabit tatil silinemez: ${date} (${fixed}).`);
    const data = this.repository.load();
    const holiday = data.holidays?.find(h => h.date === date);
    if (!holiday) throw new NotFoundError(`Tatil bulunamadı: ${date}`);
    data.holidays = data.holidays?.filter(h => h !== holiday);
    this.save(data, { action: 'tatil silindi', target: date });
    return holiday;
  }
}

function assertHasWorkingDay(days: number, startDate: string, endDate: string): void {
  if (days === 0) {
    throw new ValidationError(`Bu tarihlerde iş günü yok: ${startDate} – ${endDate} (hafta sonu veya resmi tatil).`);
  }
}

function findEmployee(data: LeaveData, id: string): Employee {
  const employee = data.employees.find(e => e.id === id);
  if (!employee) throw new NotFoundError(`Çalışan bulunamadı: ${id}`);
  return employee;
}

function assertBalance(employee: Employee, days: number): void {
  if (employee.leaveBalance < days) {
    throw new InsufficientBalanceError(
      `Yetersiz bakiye! Mevcut bakiye: ${employee.leaveBalance} gün, talep edilen: ${days} gün.`
    );
  }
}

/** Ekip, talepteki değil çalışandaki güncel yöneticiye göredir; yönetici verilmezse herkes. */
function teamOf(data: LeaveData, managerId: string | undefined): Employee[] {
  return managerId === undefined ? data.employees : data.employees.filter(e => e.managerId === managerId);
}

/** En az bir ortak gün var mı; ISO tarihler metin olarak sıralanır. */
function overlaps(request: LeaveRequest, startDate: string, endDate: string): boolean {
  return request.startDate <= endDate && startDate <= request.endDate;
}

/** Aynı gün iki kez kullanılamaz; reddedilmiş ve iptal edilmiş talepler sayılmaz. */
function assertNoOverlap(data: LeaveData, employeeId: string, startDate: string, endDate: string): void {
  const other = data.requests.find(r => r.employeeId === employeeId && r.status !== 'Reddedildi' && r.status !== 'İptal Edildi'
    && overlaps(r, startDate, endDate));
  if (other) {
    throw new ValidationError(
      `Bu tarihlerde başka bir izin talebi var: ${other.id} (${other.startDate} – ${other.endDate}, ${other.status}).`
    );
  }
}

function findRequest(data: LeaveData, id: string): LeaveRequest {
  const request = data.requests.find(r => r.id === id);
  if (!request) throw new NotFoundError(`İzin talebi bulunamadı: ${id}`);
  return request;
}

function assertPending(request: LeaveRequest, action: string): void {
  if (request.status !== 'Beklemede') {
    throw new InvalidStateError(
      `Sadece 'Beklemede' durumundaki talepler ${action}. Mevcut durum: ${request.status}`
    );
  }
}

/** Talebi yalnız atanmış yöneticisine verir. */
function findManaged(data: LeaveData, requestId: string, managerId: string): LeaveRequest {
  const request = findRequest(data, requestId);
  if (request.managerId === undefined || request.managerId !== managerId) {
    throw new UnauthorizedError(`Yetkisiz işlem: ${managerId} bu talebin yöneticisi değil.`);
  }
  return request;
}

/** Talebi yalnız atanmış yöneticisi, yalnız beklemedeyken karara bağlayabilir. */
function findDecidable(data: LeaveData, requestId: string, managerId: string, action: string): LeaveRequest {
  const request = findManaged(data, requestId, managerId);
  assertPending(request, action);
  return request;
}

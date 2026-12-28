import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { initialLeaveData } from '../application/leave-repository.ts';
import type { LeaveData, LeaveRepository } from '../application/leave-repository.ts';
import { LeaveError } from '../domain/leave.ts';

export class DataFileError extends LeaveError {}

export class JsonLeaveRepository implements LeaveRepository {
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  public load(): LeaveData {
    let text: string;
    try {
      text = readFileSync(this.file, 'utf8');
    } catch (e) {
      if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return initialLeaveData();
      throw e;
    }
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

function isLeaveData(value: unknown): value is LeaveData {
  return isRecord(value)
    && Array.isArray(value.employees)
    && value.employees.every(e => isRecord(e) && typeof e.id === 'string'
      && typeof e.leaveBalance === 'number' && e.leaveBalance >= 0)
    && Array.isArray(value.requests)
    && value.requests.every(r => isRecord(r)
      && [r.id, r.employeeId, r.startDate, r.endDate, r.type, r.status].every(f => typeof f === 'string'));
}

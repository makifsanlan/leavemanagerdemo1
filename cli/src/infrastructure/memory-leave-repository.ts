import { initialLeaveData } from '../application/leave-repository.ts';
import type { LeaveData, LeaveRepository } from '../application/leave-repository.ts';

export class MemoryLeaveRepository implements LeaveRepository {
  private data: LeaveData;

  constructor(data: LeaveData = initialLeaveData()) {
    this.data = structuredClone(data);
  }

  // Kopya verilir: dosya deposundaki gibi, kaydedilmeyen değişiklik görünmez.
  public load(): LeaveData {
    return structuredClone(this.data);
  }

  public save(data: LeaveData): void {
    this.data = structuredClone(data);
  }
}

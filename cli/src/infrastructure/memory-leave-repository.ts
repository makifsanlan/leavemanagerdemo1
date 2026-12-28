import { initialLeaveData } from '../application/leave-repository.ts';
import type { LeaveData, LeaveRepository } from '../application/leave-repository.ts';

export class MemoryLeaveRepository implements LeaveRepository {
  private data: LeaveData;
  private saved: boolean;

  constructor(data?: LeaveData) {
    this.data = structuredClone(data ?? initialLeaveData());
    this.saved = data !== undefined;
  }

  // Kopya verilir: dosya deposundaki gibi, kaydedilmeyen değişiklik görünmez.
  public load(): LeaveData {
    return structuredClone(this.data);
  }

  public save(data: LeaveData): void {
    this.data = structuredClone(data);
    this.saved = true;
  }

  public hasSavedData(): boolean {
    return this.saved;
  }
}

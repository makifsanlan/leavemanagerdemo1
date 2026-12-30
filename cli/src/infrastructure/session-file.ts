import { mkdirSync, rmSync } from 'node:fs';
import * as path from 'node:path';
import type { SessionStore } from '../application/account-stores.ts';
import { readIfExists, writeAtomically } from './files.ts';

/** Yalnız anahtarı tutar; kime ait olduğunu ve bitişini hesap dosyası bilir. */
export class SessionFile implements SessionStore {
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  public load(): string | undefined {
    const bytes = readIfExists(this.file);
    if (bytes === undefined) return undefined;
    try {
      const data: unknown = JSON.parse(bytes.toString('utf8'));
      return typeof data === 'object' && data !== null && 'token' in data && typeof data.token === 'string' ? data.token : undefined;
    } catch {
      return undefined; // Bozuk anahtar, oturum yok demektir; yeni giriş üzerine yazar.
    }
  }

  public save(token: string): void {
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeAtomically(this.file, `${JSON.stringify({ token })}\n`, 0o600);
  }

  public clear(): void {
    rmSync(this.file, { force: true });
  }
}

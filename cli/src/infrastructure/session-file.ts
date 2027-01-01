import { mkdirSync, rmSync } from 'node:fs';
import * as path from 'node:path';
import type { SessionStore } from '../application/account-stores.ts';
import { LeaveError } from '../domain/leave.ts';
import { readIfExists, writeAtomically } from './files.ts';

export class SessionFileError extends LeaveError {}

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
      return undefined; // Oturum dosyası değil ya da bozuk: oturum yok demektir.
    }
  }

  // Ayar yanlışlıkla hesap dosyasını ya da işlem kaydını gösterebilir; başka bir dosyaya dokunulmaz.
  public save(token: string): void {
    if (this.load() === undefined && readIfExists(this.file)?.length) {
      throw new SessionFileError(`Oturum dosyası değil, üzerine yazılmadı: ${this.file}. LEAVE_SESSION_FILE ayarını düzeltin veya dosyayı silin.`);
    }
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeAtomically(this.file, `${JSON.stringify({ token })}\n`, 0o600);
  }

  public clear(): void {
    if (this.load() !== undefined) rmSync(this.file, { force: true });
  }
}

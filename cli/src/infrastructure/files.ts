import { readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';

export function isMissing(e: unknown): boolean {
  return e instanceof Error && 'code' in e && e.code === 'ENOENT';
}

export function readIfExists(file: string): Buffer | undefined {
  try {
    return readFileSync(file);
  } catch (e) {
    if (isMissing(e)) return undefined;
    throw e;
  }
}

/** Var olan dosyanın tek gerçek yolu; aynı dosyanın başka adı (kısa ad, bağlantı) hesap dosyasını gizleyemesin. */
export function realPath(file: string): string {
  try {
    return realpathSync.native(file);
  } catch (e) {
    if (isMissing(e)) return file;
    throw e;
  }
}

/** Yarım kalan bir yazma asıl dosyayı bozmasın diye önce geçici dosyaya yazılır. */
export function writeAtomically(file: string, content: string | Buffer, mode?: number): void {
  const temp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temp, content, { mode });
    renameSync(temp, file);
  } catch (e) {
    rmSync(temp, { force: true });
    throw e;
  }
}

import { mkdirSync } from 'node:fs';
import * as path from 'node:path';
import type { AccountStore } from '../application/account-stores.ts';
import { ROLES } from '../domain/account.ts';
import type { Account } from '../domain/account.ts';
import { LeaveError } from '../domain/leave.ts';
import { readIfExists, writeAtomically } from './files.ts';
import { isPasswordHash } from './scrypt-hasher.ts';

export class AccountFileError extends LeaveError {}

/** Veri dosyasından ayrıdır: yedekten dönmek eski parolaları geri getirmez. */
export class JsonAccountStore implements AccountStore {
  private readonly file: string;

  constructor(dataFile: string) {
    this.file = `${dataFile}.accounts.json`;
  }

  public load(): Account[] | undefined {
    let bytes: Buffer | undefined;
    try {
      bytes = readIfExists(this.file);
    } catch (e) {
      throw new AccountFileError(`Hesap dosyası okunamadı: ${this.file} (${e instanceof Error ? e.message : String(e)})`);
    }
    if (bytes === undefined) return undefined;
    let data: unknown;
    try {
      data = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
    } catch {
      data = undefined;
    }
    if (!isAccountList(data)) throw new AccountFileError(`Hesap dosyası bozuk, değiştirilmedi: ${this.file}`);
    return data;
  }

  public save(accounts: Account[]): void {
    mkdirSync(path.dirname(this.file), { recursive: true });
    writeAtomically(this.file, `${JSON.stringify(accounts, null, 2)}\n`, 0o600);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** İK hesabı olmayan dosya da bozuktur: kimse hesap yönetemezdi. */
function isAccountList(value: unknown): value is Account[] {
  return Array.isArray(value)
    && value.every(isAccount)
    && value.some(a => a.role === 'İK')
    && new Set(value.map(a => a.id)).size === value.length;
}

function isAccount(value: unknown): value is Account {
  return isRecord(value)
    && typeof value.id === 'string'
    && ROLES.some(r => r === value.role)
    && isPasswordHash(value.passwordHash)
    && typeof value.temporary === 'boolean'
    && (value.session === undefined
      || (isRecord(value.session) && typeof value.session.tokenHash === 'string' && Number.isFinite(value.session.expiresAt)));
}

import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { PasswordHasher } from '../application/account-stores.ts';

const COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const PREFIX = `scrypt$${COST.N}$${COST.r}$${COST.p}`;
const FORMAT = /^scrypt\$131072\$8\$1\$([0-9a-f]{32})\$([0-9a-f]{64})$/;

export const isPasswordHash = (value: unknown): value is string => typeof value === 'string' && FORMAT.test(value);

export class ScryptHasher implements PasswordHasher {
  public hash(password: string): string {
    const salt = randomBytes(16);
    return `${PREFIX}$${salt.toString('hex')}$${scryptSync(password, salt, 32, COST).toString('hex')}`;
  }

  public verify(password: string, hash: string): boolean {
    const [, salt, expected] = FORMAT.exec(hash) ?? [];
    if (salt === undefined || expected === undefined) return false;
    return timingSafeEqual(scryptSync(password, Buffer.from(salt, 'hex'), 32, COST), Buffer.from(expected, 'hex'));
  }
}

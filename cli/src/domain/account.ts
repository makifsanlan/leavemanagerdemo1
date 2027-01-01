import { LeaveError, ValidationError } from './leave.ts';

export const ROLES = ['Çalışan', 'Yönetici', 'İK'] as const;
export type Role = (typeof ROLES)[number];

export const SESSION_MS = 8 * 60 * 60 * 1000;

export interface Session {
  tokenHash: string;
  expiresAt: number; // epoch milisaniye
}

export interface Account {
  id: string;
  role: Role;
  passwordHash: string;
  /** Parolayı İK verdi; sahibi değiştirmeden başka işlem yapamaz. */
  temporary: boolean;
  /** Hesap başına tek oturum vardır. */
  session?: Session;
}

/** Giriş yok, süresi dolmuş veya kapatılmış. */
export class UnauthenticatedError extends LeaveError {}

export function parseRole(value: string): Role {
  const role = ROLES.find(r => r === value.normalize('NFC'));
  if (!role) throw new ValidationError(`Geçersiz rol: ${value}. Geçerli roller: ${ROLES.join(', ')}.`);
  return role;
}

export function validateAccountId(id: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new ValidationError(`Geçersiz hesap kimliği: ${id} (yalnız harf, rakam, - ve _).`);
  }
  return id;
}

/** Aynı harfin iki Unicode yazımı aynı parola sayılsın diye tek biçime çevrilir. */
export const normalizePassword = (password: string): string => password.normalize('NFC');

export function validatePassword(password: string): string {
  const normalized = normalizePassword(password);
  const length = [...normalized].length;
  if (length < 8 || length > 128 || /\p{Cc}/u.test(normalized)) {
    throw new ValidationError('Geçersiz parola: 8–128 karakter olmalı, denetim karakteri içeremez.');
  }
  return normalized;
}

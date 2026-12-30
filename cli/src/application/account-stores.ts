import type { Account } from '../domain/account.ts';

export interface AccountStore {
  /** Kurulum yapılmadıysa undefined; dosya bozuksa hata verir, korumasız çalışmaya düşmez. */
  load(): Account[] | undefined;
  save(accounts: Account[]): void;
}

/** Bu bilgisayardaki kişinin oturum anahtarı. */
export interface SessionStore {
  load(): string | undefined;
  save(token: string): void;
  clear(): void;
}

export interface PasswordHasher {
  hash(password: string): string;
  verify(password: string, hash: string): boolean;
}

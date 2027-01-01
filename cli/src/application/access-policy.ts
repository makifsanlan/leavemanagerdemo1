import type { Account } from '../domain/account.ts';
import { UnauthorizedError } from '../domain/leave.ts';

/**
 * public: giriş gerekmez · password: geçici parolayla da çalışır · login: giriş yeter ·
 * self: kişi kendi adına · manager: Yönetici kendi adına · view: kendisi, yöneticisi, İK ·
 * team: Yönetici kendi ekibi için, İK herkes için · hr: yalnız İK · accounts: yalnız İK, kurulumdan önce kapalı ·
 * audit: giriş yeter, kurulumdan önce kapalı
 */
export type Access = 'public' | 'password' | 'login' | 'self' | 'manager' | 'view' | 'team' | 'hr' | 'accounts' | 'audit';

export interface Identity {
  employee?: string;
  manager?: string;
}

/** Yetkiyi denetler ve komutun kimin adına çalışacağını döndürür; yetki yoksa hata verir. */
export function authorize(
  account: Account,
  access: Exclude<Access, 'public'>,
  given: Identity,
  managerOf: (employeeId: string) => string | undefined
): Identity {
  if (account.temporary && access !== 'password') {
    throw new UnauthorizedError('Parolanız geçici. Önce değiştirin: leave account password');
  }
  switch (access) {
    case 'password':
    case 'login':
    case 'audit':
      return given;
    case 'self':
      return { ...given, employee: own(account, given.employee) };
    case 'manager':
      if (account.role !== 'Yönetici') throw new UnauthorizedError('Yetkisiz işlem: bu komut Yönetici rolü ister.');
      return { ...given, manager: own(account, given.manager) };
    case 'view': {
      const employee = given.employee ?? account.id;
      const allowed = employee === account.id || account.role === 'İK'
        || (account.role === 'Yönetici' && managerOf(employee) === account.id);
      if (!allowed) throw new UnauthorizedError(`Yetkisiz işlem: ${employee} kaydını göremezsiniz.`);
      return { ...given, employee };
    }
    case 'team':
      if (account.role === 'İK') return given;
      if (account.role !== 'Yönetici') throw new UnauthorizedError('Yetkisiz işlem: bu komut Yönetici veya İK rolü ister.');
      return { ...given, manager: own(account, given.manager) };
    case 'hr':
    case 'accounts':
      if (account.role !== 'İK') throw new UnauthorizedError('Yetkisiz işlem: bu komut İK rolü ister.');
      return given;
  }
}

function own(account: Account, given: string | undefined): string {
  if (given !== undefined && given !== account.id) {
    throw new UnauthorizedError(`Yetkisiz işlem: ${account.id} olarak giriş yaptınız, ${given} adına işlem yapamazsınız.`);
  }
  return account.id;
}

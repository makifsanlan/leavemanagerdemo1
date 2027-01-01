import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { recorderFor } from '../src/application/audit-recorder.ts';
import { LeaveService } from '../src/application/leave-service.ts';
import { canSee } from '../src/domain/audit.ts';
import type { AuditEntry, AuditEvent } from '../src/domain/audit.ts';
import { JsonAuditLog } from '../src/infrastructure/json-audit-log.ts';
import { MemoryLeaveRepository } from '../src/infrastructure/memory-leave-repository.ts';
import { SessionFile } from '../src/infrastructure/session-file.ts';

function folder(t: TestContext): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-audit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const entry = (actor: string, event: Partial<AuditEvent>): AuditEntry =>
  ({ id: 'x', at: '2026-06-01T09:00:00.000Z', actor, action: 'çalışan güncellendi', ...event });
const managerOf = (id: string) => ({ 'emp-1': 'mgr-1', 'emp-2': 'mgr-2' })[id];

test('AC-5, AC-6: who sees which entry', () => {
  const everyone = ['emp-1', 'emp-2', 'mgr-1', 'mgr-2', 'mgr-3', 'hr-1'];
  const sees = (e: AuditEntry) => everyone.filter(id =>
    canSee({ id, role: id.startsWith('emp') ? 'Çalışan' : id.startsWith('mgr') ? 'Yönetici' : 'İK' }, e, managerOf));
  assert.deepEqual(sees(entry('emp-1', { subject: 'emp-1' })), ['emp-1', 'mgr-1', 'hr-1']);
  assert.deepEqual(sees(entry('mgr-3', { subject: 'emp-1' })), ['emp-1', 'mgr-1', 'mgr-3', 'hr-1']);
  assert.deepEqual(sees(entry('hr-1', { subject: 'emp-2', manager: { from: 'mgr-1', to: 'mgr-3' } })), ['emp-2', 'mgr-1', 'mgr-2', 'mgr-3', 'hr-1']);
  assert.deepEqual(sees(entry('hr-1', { subject: 'mgr-2' })), ['mgr-2', 'hr-1']);
  assert.deepEqual(sees(entry('hr-1', { target: '2026-05-27' })), everyone);
  // Çalışan rolündeki kişi ekip yönetmez; eski yöneticiliği ona kayıt açmaz.
  assert.equal(canSee({ id: 'mgr-1', role: 'Çalışan' }, entry('hr-1', { subject: 'emp-1', manager: { from: 'mgr-1', to: 'mgr-3' } }), managerOf), false);
});

test('AC-8: when the data cannot be written the entry is taken back', t => {
  const data = path.join(folder(t), 'data.json');
  const log = new JsonAuditLog(data);
  const file = `${data}.audit.jsonl`;
  class FullDisk extends MemoryLeaveRepository {
    public during = (): void => {};
    public override save(): void {
      this.during();
      throw new Error('disk dolu');
    }
  }
  const repository = new FullDisk();
  const service = new LeaveService(repository, recorderFor(log, 'hr-1'));
  assert.throws(() => service.addHoliday('2026-05-27', 'Bayram'), /disk dolu/);
  assert.equal(existsSync(file), false);

  recorderFor(log, 'hr-1')({ action: 'tatil eklendi', target: '2026-05-26' }, () => {});
  const before = readFileSync(file, 'utf8');
  assert.throws(() => service.addHoliday('2026-05-27', 'Bayram'), /disk dolu/);
  assert.equal(readFileSync(file, 'utf8'), before);

  // Arada başka bir komutun eklediği kayıt korunur.
  repository.during = () => { log.append(entry('mgr-1', { subject: 'emp-1' })); };
  assert.throws(() => service.addHoliday('2026-05-27', 'Bayram'), /disk dolu/);
  assert.deepEqual(log.load().map(e => e.actor), ['hr-1', 'mgr-1']);
});

test('AC-8: the entry is written before the change', t => {
  const log = new JsonAuditLog(path.join(folder(t), 'data.json'));
  const seen = recorderFor(log, 'hr-1', () => Date.parse('2026-06-01T09:00:00Z'))({ action: 'tatil eklendi', target: '2026-05-27' }, () => log.load());
  assert.deepEqual(seen.map(e => [e.at, e.actor, e.action, e.target]), [['2026-06-01T09:00:00.000Z', 'hr-1', 'tatil eklendi', '2026-05-27']]);
});

test('AC-8: every kind of damage is refused and the file is kept', t => {
  const data = path.join(folder(t), 'data.json');
  const log = new JsonAuditLog(data);
  const file = `${data}.audit.jsonl`;
  log.append(entry('hr-1', { subject: 'emp-1', balance: { from: 1, to: 2 } }));
  const valid = readFileSync(file, 'utf8');
  for (const text of ['', valid.trimEnd(), `${valid}\n`, `${valid}{"id":`, valid.replace('güncellendi', 'silindi'), valid.replace('2026-06-01', 'dün'), valid.replace('"from":1', '"from":"1"')]) {
    writeFileSync(file, text);
    assert.throws(() => log.load(), /İşlem kaydı bozuk/, text);
    assert.throws(() => log.append(entry('hr-1', {})), /İşlem kaydı bozuk/, text);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
});

test('the session file setting never overwrites or deletes another file', t => {
  const file = path.join(folder(t), 'other.json');
  const session = new SessionFile(file);
  for (const text of ['önemli', '[]', '{"id":"x"}\n']) {
    writeFileSync(file, text);
    session.clear();
    assert.throws(() => session.save('anahtar'), /Oturum dosyası değil/);
    assert.equal(readFileSync(file, 'utf8'), text);
  }
  rmSync(file);
  session.save('ilk');
  session.save('ikinci');
  assert.equal(session.load(), 'ikinci');
  session.clear();
  assert.equal(existsSync(file), false);
});

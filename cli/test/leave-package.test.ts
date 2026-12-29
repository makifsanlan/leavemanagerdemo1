import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const CLI = path.resolve(import.meta.dirname, '..');

test('CB-1 (spec 0008): the ANEW package does not contain the leave app', t => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'leave-package-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of ['package.json', 'README.md']) copyFileSync(path.join(CLI, file), path.join(dir, file));
  // Yer tutucular: derleme yapılmamışken leave.cjs zaten bulunmaz ve test boşuna geçerdi.
  mkdirSync(path.join(dir, 'dist'));
  for (const file of ['anew.cjs', 'leave.cjs']) writeFileSync(path.join(dir, 'dist', file), '');

  // Windows'ta npm bir .cmd dosyasıdır, kabuk ister.
  const r = spawnSync('npm pack --dry-run --json --ignore-scripts --no-update-notifier', { cwd: dir, shell: true, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  // npm 11'e kadar dizi, npm 12'de paket adıyla anahtarlanmış nesne döner.
  const [pack] = Object.values(JSON.parse(r.stdout) as Record<string, { files: { path: string }[] }>);
  assert.deepEqual(pack.files.map(f => f.path).sort(), ['README.md', 'dist/anew.cjs', 'package.json']);
});

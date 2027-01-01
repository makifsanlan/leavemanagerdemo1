import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { passwordReader } from '../src/password-prompt.ts';

function terminal() {
  const raw: boolean[] = [];
  const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: (on: boolean) => raw.push(on) });
  const output = new PassThrough();
  return { raw, input, output, shown: () => String(output.read() ?? '') };
}

test('AC-10: the terminal shows the question but never the typed password', async () => {
  const { raw, input, output, shown } = terminal();
  const ask = passwordReader(false, input, output);
  const answer = ask('Parola');
  for (const key of ['g', 'i', 'z', 'x', '\u007f', 'l', 'ı', '\r']) input.write(key);
  assert.equal(await answer, 'gizlı');
  assert.equal(shown(), 'Parola: \n');
  assert.deepEqual(raw, [true, false]);
});

test('AC-10: lines pasted together answer the questions in order', async () => {
  const { input, output } = terminal();
  const ask = passwordReader(false, input, output);
  const first = ask('Parola');
  input.write('birinci\r\nikinci\r\n');
  assert.equal(await first, 'birinci');
  assert.equal(await ask('Tekrar'), 'ikinci');
});

test('AC-10: Ctrl-C cancels and restores the terminal', async () => {
  const { raw, input, output } = terminal();
  const answer = passwordReader(false, input, output)('Parola');
  input.write('yarım\u0003');
  await assert.rejects(answer, /iptal edildi/);
  assert.deepEqual(raw, [true, false]);
});

test('AC-10: without a terminal the password is read only with --password-stdin', async () => {
  assert.throws(() => passwordReader(false, new PassThrough()), /terminal değil/);
  assert.throws(() => passwordReader(true, terminal().input), /yönlendirildiğinde/);
  const input = new PassThrough();
  input.end('ilk parola\r\nşifre\n');
  const ask = passwordReader(true, input);
  assert.deepEqual([await ask(''), await ask('')], ['ilk parola', 'şifre']);
  await assert.rejects(ask(''), /yeterli parola satırı yok/);
});

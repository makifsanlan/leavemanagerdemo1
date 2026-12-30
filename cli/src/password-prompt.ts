import { LeaveError, ValidationError } from './domain/leave.ts';

export type AskPassword = (label: string) => Promise<string>;

export interface PasswordInput extends NodeJS.ReadableStream {
  isTTY?: boolean;
  setRawMode?: (raw: boolean) => unknown;
}

export class CancelledError extends LeaveError {}

/** Parolayı terminalde göstermeden ya da --password-stdin ile girdiden satır satır okur. */
export function passwordReader(fromStdin: boolean, input: PasswordInput = process.stdin, output: NodeJS.WritableStream = process.stderr): AskPassword {
  if (fromStdin) {
    if (input.isTTY) throw new ValidationError('--password-stdin yalnız girdi yönlendirildiğinde kullanılır.');
    return lineReader(input);
  }
  if (!input.isTTY || !input.setRawMode) {
    throw new ValidationError('Parola gizli sorulamıyor: girdi bir terminal değil. PowerShell kullanın veya --password-stdin verin.');
  }
  return hiddenReader(input, output);
}

function lineReader(input: PasswordInput): AskPassword {
  let lines: string[] | undefined;
  return async () => {
    lines ??= await readLines(input);
    const line = lines.shift();
    if (line === undefined) throw new ValidationError('Girdide yeterli parola satırı yok.');
    return line;
  };
}

async function readLines(input: PasswordInput): Promise<string[]> {
  const chunks: Buffer[] = [];
  for await (const chunk of input) chunks.push(Buffer.from(chunk));
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new ValidationError('Girdideki parola UTF-8 değil.');
  }
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

function hiddenReader(input: PasswordInput, output: NodeJS.WritableStream): AskPassword {
  let pending = ''; // Tek seferde yapıştırılan birden çok satırın kalanı.
  return label => new Promise((resolve, reject) => {
    let typed: string[] = [];
    const finish = (settle: () => void): void => {
      input.off('data', onData);
      input.off('end', onEnd);
      input.setRawMode?.(false);
      input.pause();
      output.write('\n');
      settle();
    };
    const cancel = (): void => finish(() => reject(new CancelledError('İşlem iptal edildi, değişiklik yapılmadı.')));
    const onEnd = (): void => cancel();
    const onData = (chunk: string | Buffer): void => {
      const chars = [...pending + chunk.toString()];
      pending = '';
      for (const [i, char] of chars.entries()) {
        if (char === '\u0003' || char === '\u0004') return cancel();
        if (char === '\r' || char === '\n') {
          pending = chars.slice(char === '\r' && chars[i + 1] === '\n' ? i + 2 : i + 1).join('');
          return finish(() => resolve(typed.join('')));
        }
        if (char === '\u007f' || char === '\b') typed = typed.slice(0, -1);
        else typed.push(char);
      }
    };
    output.write(`${label}: `);
    input.setEncoding('utf8');
    input.setRawMode?.(true);
    input.on('data', onData);
    input.on('end', onEnd);
    input.resume();
    if (pending) onData('');
  });
}

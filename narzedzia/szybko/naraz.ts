import { execFile } from 'node:child_process';
import { join } from 'node:path';

const KORZEN = join(import.meta.dirname, '../..');

export async function puscNaraz(...programy: readonly (readonly string[])[]): Promise<boolean> {
  const wyniki = await Promise.all(
    programy.map(
      ([program = '', ...argumenty]) =>
        new Promise<boolean>((gotowe) => {
          execFile(process.execPath, [join(KORZEN, program), ...argumenty], { cwd: KORZEN, maxBuffer: 2 ** 28 }, (blad, stdout, stderr) => {
            console.log(`${stdout}${stderr}`.trim());
            gotowe(blad === null);
          });
        }),
    ),
  );

  return wyniki.every(Boolean);
}

const TYPY = ['narzedzia/typy.ts', '--pomin-bez-zaleznosci'];

export const TYPY_I_LINT = [TYPY, ['narzedzia/lint/sprawdz.ts', '--zmienione-od-main']];

export const PRZED_COMMITEM = [TYPY, ['narzedzia/lint/sprawdz.ts', '--zmienione']];

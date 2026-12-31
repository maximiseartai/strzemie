/**
 * Robi kopię zbudowanego programu, do której Playwright może zajrzeć od środka. Różni się od wydawanej jednym bezpiecznikiem,
 * bo bez `--inspect` nie da się kliknąć menu ani podstawić okna systemu. Główną drogę test przechodzi na nietkniętej paczce.
 */
import { cpSync, constants, globSync, rmSync } from 'node:fs';
import { flipFuses, FuseV1Options, FuseVersion } from '@electron/fuses';
import { katalogProgramu, KOPIA, plikProgramu } from './paczka.ts';

export default async function przygotuj(): Promise<void> {
  // Zanim cokolwiek ruszy, bo program z „ę” w nazwie pliku pada na Macu na starcie i pokazuje okno awarii.
  const obce = globSync(['*', '*.app/Contents/{MacOS,Frameworks}/*', '*.app/Contents/Frameworks/*.app/Contents/MacOS/*'], { cwd: katalogProgramu() }).filter((n) => /[^\x20-\x7e]/.test(n));
  if (obce.length > 0) throw new Error(`Nazwy plików programu muszą być bez polskich liter: ${obce.join(', ')}`);
  rmSync(KOPIA, { recursive: true, force: true });
  cpSync(katalogProgramu(), KOPIA, { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE });
  await flipFuses(plikProgramu(KOPIA), { version: FuseVersion.V1, resetAdHocDarwinSignature: process.platform === 'darwin', [FuseV1Options.EnableNodeCliInspectArguments]: true });
}

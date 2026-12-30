/**
 * Zamrożenie miarki: jeden skrót SHA-256 z kodu, danych i punktu wyjścia. Silnika nie obejmuje, bo to jego wolno zmieniać.
 *
 *   npx tsx weryfikacja/laboratorium/miarka/skrot.ts          pokazuje skrót
 *   npx tsx weryfikacja/laboratorium/miarka/skrot.ts --zapisz zamraża. Robi to tylko autor miarki, w osobnym commicie z powodem.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PLIKI = [
  'dane.ts', 'granica.ts', 'miarka.ts', 'ocena.ts', 'odlozone.ts', 'przewidywanie.ts', 'skrot.ts', 'punkt-wyjscia.json', '../belki.ts',
  ...['badania', 'poprawki-badan', 'powtorzone-badania', 'zbior-zapieczetowany'].map((n) => `../../../research/dane/${n}.json`),
];
const ZAPISANY = new URL('zamrozona.txt', import.meta.url);

export function sprawdzSkrot(): { jest: string; zgodny: boolean } {
  const h = createHash('sha256');
  for (const p of PLIKI) {
    const plik = new URL(p, import.meta.url);
    h.update(`${p}\n`).update(existsSync(plik) ? readFileSync(plik) : 'brak');
  }
  const jest = h.digest('hex');
  return { jest, zgodny: existsSync(ZAPISANY) && readFileSync(ZAPISANY, 'utf8').trim() === jest };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { jest } = sprawdzSkrot();
  if (process.argv.includes('--zapisz')) writeFileSync(ZAPISANY, `${jest}\n`);
  console.log(jest);
}

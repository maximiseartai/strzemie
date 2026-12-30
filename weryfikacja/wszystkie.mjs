/** Puszcza naraz wszystkie porównania `porownaj*.ts` z tego katalogu i jego podkatalogów. Nowe porównanie wystarczy tu położyć. Kod wyjścia jest najgorszy z nich. */
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const katalog = fileURLToPath(new URL('.', import.meta.url));
const kolejka = readdirSync(katalog, { recursive: true }).filter((p) => /^(\w+\/)?porownaj[^/]*\.ts$/.test(p)).sort();
let najgorszy = 0;

const uruchom = (plik) => new Promise((gotowe) => {
  const proces = spawn(process.execPath, ['--import', 'tsx', `${katalog}${plik}`], { cwd: `${katalog}..` });
  let tekst = '';
  for (const strumien of [proces.stdout, proces.stderr]) strumien.on('data', (d) => { tekst += d; });
  proces.on('close', (kod) => {
    console.log(`\n=== ${plik}${kod === 0 ? '' : `, KOD ${kod}`}\n${tekst.trimEnd()}`);
    najgorszy = Math.max(najgorszy, kod ?? 1);
    gotowe();
  });
});
await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, async () => {
  for (let plik = kolejka.shift(); plik; plik = kolejka.shift()) await uruchom(plik);
}));
process.exit(najgorszy);

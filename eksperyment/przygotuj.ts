/**
 * Krok 1 eksperymentu: zbiory pokazowy, sprawdzający i kalibracyjny, polecenia dla ślepych sesji i skróty wszystkiego.
 * Można uruchamiać wiele razy, dopóki nie ma żadnej próby. Ten sam plan daje te same pliki.
 */
import { existsSync } from 'node:fs';
import { tabelaDlaLlm, type Zestaw } from '@strzemie/zestaw';
import { generujZbior, naJson, nazwyWariantu, opisWariantu, plik, przerwij, sha256, wczytajPlan, zapisz, zapiszZbior, type Skroty, type ZbiorJawny } from './wspolne.ts';
import { wczytajOdniesienie } from './zamrozenie.ts';

if (existsSync(plik('proby'))) przerwij('Są już próby w eksperyment/proby. Zbiorów i poleceń nie wolno teraz zmieniać.');
const { plan, sha256: planSha, blok } = wczytajPlan();

const zestawy = {} as Record<ZbiorJawny, Zestaw>;
const skroty: Skroty = { plan: planSha, zbiory: {} as Skroty['zbiory'], polecenia: {} as Skroty['polecenia'] };
for (const zbior of Object.keys(plan.ziarna) as ZbiorJawny[]) {
  zestawy[zbior] = await generujZbior(plan, zbior, plan.ziarna[zbior]);
  skroty.zbiory[zbior] = zapiszZbior(zestawy[zbior], zbior);
}

const dawne = plan.odniesienie && wczytajOdniesienie(plan.odniesienie);
if (dawne && dawne.zamrozenie.skroty.zbiory.pokazowy !== skroty.zbiory.pokazowy) przerwij('Zbiór pokazowy jest inny niż w eksperymencie, z którym porównujemy.');

for (const id of Object.keys(plan.poprawek)) {
  const { rekordy } = zestawy.pokazowy;
  const { wariant, belek } = opisWariantu(id);
  const polecenie = trescPolecenia(blok(wariant), rekordy.length, belek)
    .replace('{{koncowka}}\n', () => blok('koncowka'))
    .replace('{{dane}}\n', () => tabelaDlaLlm(rekordy.slice(0, belek ?? rekordy.length), nazwyWariantu(id)));
  zapisz(plik('wejscie', id, 'polecenie.md'), polecenie);
  skroty.polecenia[id] = sha256(polecenie);
}
zapisz(plik('skroty.json'), naJson(skroty));
console.log(naJson(skroty));

/** Przy krótszej tabeli zmienia się w poleceniu tylko liczba przypadków w pierwszym zdaniu. */
function trescPolecenia(tresc: string, wszystkich: number, belek: number | null): string {
  if (belek === null) return tresc;
  const zdanie = `Masz tabelę ${wszystkich} `;
  if (belek > wszystkich || !tresc.startsWith(zdanie)) przerwij(`Nie da się ułożyć polecenia z ${belek} belkami.`);
  return tresc.replace(zdanie, `Masz tabelę ${belek} `);
}

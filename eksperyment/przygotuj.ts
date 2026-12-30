/**
 * Krok 1 eksperymentu: zbiory pokazowy, sprawdzający i kalibracyjny, polecenia dla ślepych sesji i skróty wszystkiego.
 * Można uruchamiać wiele razy, dopóki nie ma żadnej próby. Ten sam plan daje te same pliki.
 */
import { existsSync } from 'node:fs';
import { NAZWY_WARIANTU, tabelaDlaLlm, WARIANTY, type Zestaw } from '@strzemie/zestaw';
import { generujZbior, naJson, plik, przerwij, sha256, wczytajPlan, zapisz, zapiszZbior, type Skroty, type ZbiorJawny } from './wspolne.ts';

if (existsSync(plik('proby'))) przerwij('Są już próby w eksperyment/proby. Zbiorów i poleceń nie wolno teraz zmieniać.');
const { plan, sha256: planSha, blok } = wczytajPlan();

const zestawy = {} as Record<ZbiorJawny, Zestaw>;
const skroty: Skroty = { plan: planSha, zbiory: {} as Skroty['zbiory'], polecenia: {} as Skroty['polecenia'] };
for (const zbior of Object.keys(plan.ziarna) as ZbiorJawny[]) {
  zestawy[zbior] = await generujZbior(plan, zbior, plan.ziarna[zbior]);
  skroty.zbiory[zbior] = zapiszZbior(zestawy[zbior], zbior);
}

for (const wariant of WARIANTY) {
  const polecenie = blok(wariant)
    .replace('{{koncowka}}\n', () => blok('koncowka'))
    .replace('{{dane}}\n', () => tabelaDlaLlm(zestawy.pokazowy.rekordy, NAZWY_WARIANTU[wariant]));
  zapisz(plik('wejscie', wariant, 'polecenie.md'), polecenie);
  skroty.polecenia[wariant] = sha256(polecenie);
}
zapisz(plik('skroty.json'), naJson(skroty));
console.log(naJson(skroty));

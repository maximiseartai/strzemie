/**
 * Jedyna ocena końcowa. Zbiory testowe powstają dopiero tutaj, z ziarna wziętego ze skrótu zamrożonych algorytmów.
 * Wynik trafia do `wyniki/ocena.json`, który pokazuje aplikacja. Drugie uruchomienie jest zablokowane.
 */
import { existsSync } from 'node:fs';
import { NAZWY_WARIANTU, WIELKOSCI, zOcena } from '@strzemie/zestaw';
import { kluczPrzekroju, metodaZKodu, metodyBazowe, metodyWzorcowe, ocen, type MetodaDoOceny } from '@strzemie/zestaw/node';
import {
  czytaj, generujZbior, metodaGbr, naJson, plik, przerwij, sha256, wczytajPlan, wczytajSkroty, wczytajZbior, zapisz, zapiszZbior,
} from './wspolne.ts';
import { zZamrozenie } from './zamrozenie.ts';

const NAZWY = { A: 'LLM A: same dane', B: 'LLM B: dane i mechanika', C: 'LLM C: bez danych' } as const;

if (existsSync(plik('wyniki', 'ocena.json'))) przerwij('Test końcowy już się odbył. Poprawiony algorytm to nowy eksperyment z nowym testem.');
if (!existsSync(plik('zamrozenie.json'))) przerwij('Najpierw uruchom: node eksperyment/zamroz.ts');
const { plan, sha256: planSha } = wczytajPlan();
const skroty = wczytajSkroty(planSha);
const tekst = czytaj(plik('zamrozenie.json'));
const skrot = sha256(tekst);
if (skrot !== czytaj(plik('zamrozenie.sha256')).trim()) przerwij('zamrozenie.json zmienił się po zamrożeniu.');
const zamrozenie = zZamrozenie.parse(JSON.parse(tekst));
if (JSON.stringify(zamrozenie.skroty) !== JSON.stringify(skroty)) przerwij('Zamrożenie dotyczy innego planu, zbiorów albo poleceń.');

const pokazowy = wczytajZbior('pokazowy', skroty);
const sprawdzajacy = wczytajZbior('sprawdzajacy', skroty);
const kalibracyjny = wczytajZbior('kalibracyjny', skroty);
const odNowa = await generujZbior(plan, 'pokazowy', plan.ziarna.pokazowy);
if (JSON.stringify(odNowa.rekordy) !== JSON.stringify(pokazowy.rekordy)) przerwij('Silnik liczy dziś inaczej niż wtedy, gdy LLM oglądał dane. Test nie byłby uczciwy.');

const ziarno = Number.parseInt(skrot.slice(0, 8), 16);
const pomin = new Set([pokazowy, sprawdzajacy, kalibracyjny].flatMap((z) => z.rekordy.map(kluczPrzekroju)));
const zbiory = [];
for (const zbior of ['testowy', 'poza_zakresem', 'trudny'] as const) {
  const zestaw = await generujZbior(plan, zbior, ziarno, pomin);
  zbiory.push({ zestaw, sha256: zapiszZbior(zestaw, zbior) });
}
const testowy = zbiory[0]!.zestaw;

const llm = zamrozenie.algorytmy.map(({ wariant, kod }): MetodaDoOceny => {
  const m = metodaZKodu({
    id: `llm-${wariant}`, nazwa: NAZWY[wariant], rodzaj: 'llm', zrodlo: kod, nazwy: NAZWY_WARIANTU[wariant], wielkosci: WIELKOSCI, zasady: 'zPolecenia',
  }, testowy);
  return m.ok ? m.metoda : przerwij(`Zamrożony kod ${wariant} nie działa: ${m.bledy.join(' ')}`);
});
const ocena = ocen({
  zamrozenie: skrot, progi: plan.progi, kalibracyjny, zbiory,
  metody: [...metodyWzorcowe(testowy), ...metodyBazowe(pokazowy, testowy), metodaGbr(pokazowy, [kalibracyjny, ...zbiory.map((z) => z.zestaw)]), ...llm],
});
for (const { wariant, k } of zamrozenie.algorytmy) {
  const policzone = ocena.metody.find((m) => m.id === `llm-${wariant}`)!.k;
  if (WIELKOSCI.some((w) => policzone[w] !== k[w])) przerwij(`Współczynniki k wariantu ${wariant} są inne niż w zamrożeniu.`);
}
zapisz(plik('wyniki', 'ocena.json'), naJson(zOcena.parse(ocena)));

console.log(`Ziarno ${ziarno} ze skrótu ${skrot}\n\n| Zbiór | Stan | Metoda | MAPE | p95 | Najgorszy po k | Progi |\n|---|---|---|---:|---:|---:|---|`);
for (const w of ocena.wiersze.filter((v) => v.wersja === 'srodkowa' && v.metoda.startsWith('llm'))) {
  const b = ocena.wiersze.find((v) => v.wersja === 'bezpieczna' && v.zbior === w.zbior && v.metoda === w.metoda && v.wielkosc === w.wielkosc)!;
  console.log(`| ${[w.zbior, w.wielkosc, w.metoda, w.miary.mape.toFixed(1), w.miary.p95.toFixed(1), b.miary.najgorszy?.odchylka.toFixed(1) ?? 'brak', w.spelnia !== false && b.spelnia ? 'spełnia' : 'nie spełnia'].join(' | ')} |`);
}

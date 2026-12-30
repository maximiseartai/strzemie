/**
 * Jedyna ocena końcowa. Zbiory testowe powstają dopiero tutaj, z ziarna wziętego ze skrótu zamrożonych algorytmów.
 * Wynik trafia do `wyniki/ocena.json`, który pokazuje aplikacja. Drugie uruchomienie jest zablokowane.
 */
import { existsSync } from 'node:fs';
import { jsonNaZestaw, policzMiary, WIELKOSCI, zOcena, ZBIORY, type Zestaw } from '@strzemie/zestaw';
import { kluczPrzekroju, metodaZKodu, metodyBazowe, metodyWzorcowe, ocen, type MetodaDoOceny } from '@strzemie/zestaw/node';
import {
  czytaj, generujZbior, metodaGbr, naJson, nazwyWariantu, opisWariantu, plik, przerwij, sha256, wczytajPlan, wczytajSkroty, wczytajZbior, zapisz, zapiszZbior,
  type KaryProb,
} from './wspolne.ts';
import { wczytajOdniesienie, zZamrozenie, type Zamrozenie } from './zamrozenie.ts';

const NAZWY = { A: 'LLM A: same dane', B: 'LLM B: dane i mechanika', C: 'LLM C: bez danych' } as const;
const nazwa = (id: string): string => {
  const { wariant, belek } = opisWariantu(id);
  return belek === null ? NAZWY[wariant] : `${NAZWY[wariant]}, ${belek} belek`;
};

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
const dawne = plan.odniesienie && wczytajOdniesienie(plan.odniesienie);
const dawneZbiory = dawne ? ZBIORY.filter((z) => z !== 'wlasny').map((z) => jsonNaZestaw(czytaj(dawne.plik('zbiory', `${z}.json`)))) : [];
const pomin = new Set([pokazowy, sprawdzajacy, kalibracyjny, ...dawneZbiory].flatMap((z) => z.rekordy.map(kluczPrzekroju)));
const zbiory = [];
for (const zbior of ['testowy', 'poza_zakresem', 'trudny'] as const) {
  const zestaw = await generujZbior(plan, zbior, ziarno, pomin);
  zbiory.push({ zestaw, sha256: zapiszZbior(zestaw, zbior) });
}
const testowy = zbiory[0]!.zestaw;

const metodaLlm = (id: string, kod: string, czasNa: Zestaw | null): MetodaDoOceny => {
  const m = metodaZKodu({
    id: `llm-${id}`, nazwa: nazwa(id), rodzaj: 'llm', zrodlo: kod, nazwy: nazwyWariantu(id), wielkosci: WIELKOSCI, zasady: 'zPolecenia',
  }, czasNa);
  return m.ok ? m.metoda : przerwij(`Zamrożony kod ${id} nie działa: ${m.bledy.join(' ')}`);
};
const llm = zamrozenie.algorytmy.map(({ wariant, kod }) => metodaLlm(wariant, kod, testowy));
if (plan.odniesienie && dawne) {
  const { wariant } = plan.odniesienie;
  const id = `${wariant}${pokazowy.rekordy.length}`;
  const { kod } = dawne.zamrozenie.algorytmy.find((a) => a.wariant === wariant) ?? przerwij(`Zamknięty eksperyment nie ma kodu ${wariant}.`);
  llm.push(metodaLlm(id, kod, testowy));
  zapisz(plik('wyniki', 'proby.json'), naJson({
    ...Object.fromEntries(Object.keys(plan.poprawek).map((w) => [w, karyProb(zamrozenie, w, plik)])),
    [id]: karyProb(dawne.zamrozenie, wariant, dawne.plik),
  } satisfies KaryProb));
}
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

/** Najlepsza runda każdej próby na belkach kalibracyjnych, których wyników żaden autor nie dostał. null = próba bez działającego kodu. */
function karyProb({ proby }: Zamrozenie, wariant: string, plikEksperymentu: (...czesci: string[]) => string): (number | null)[] {
  return Array.from({ length: plan.prob }, (_, i) => i + 1).map((proba) => {
    const dzialajace = proby.flatMap((p) => (p.wariant === wariant && p.proba === proba && p.kara !== null ? [{ runda: p.runda, kara: p.kara }] : []));
    if (dzialajace.length === 0) return null;
    const { runda } = dzialajace.reduce((a, b) => (b.kara < a.kara ? b : a));
    const szacunki = metodaLlm(wariant, czytaj(plikEksperymentu('proby', `${wariant}-${proba}`, `runda-${runda}`, 'kod.js')), null).szacuj(kalibracyjny);
    return WIELKOSCI.reduce((s, w, i) => s + policzMiary(kalibracyjny.rekordy, w, szacunki.map((v) => v[i]!)).kara, 0) / WIELKOSCI.length;
  });
}

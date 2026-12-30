/**
 * Linie bazowe, z którymi porównujemy algorytmy od LLM.
 *   node eksperyment/linie-bazowe.ts            na zbiorach z planu, ocena na zbiorze sprawdzającym
 *   node eksperyment/linie-bazowe.ts --pilotaz  na osobnych, dużych zbiorach, z których powstały progi w planie
 */
import { FORMATY, OPIS_WIELKOSCI, WIELKOSCI, type Ocena, type Zestaw } from '@strzemie/zestaw';
import { metodyBazowe, metodyWzorcowe, ocen } from '@strzemie/zestaw/node';
import { generujZbior, metodaGbr, naJson, plik, wczytajPlan, wczytajSkroty, wczytajZbior, sha256, zapisz } from './wspolne.ts';

/** Inne niż w planie, więc progi nie powstały z belek użytych później do oceny. */
const ZIARNA_PILOTAZU = { pokazowy: 101, kalibracyjny: 102, testowy: 103, poza_zakresem: 104, trudny: 105 };

const { plan, sha256: planSha } = wczytajPlan();
const pilotaz = process.argv.includes('--pilotaz');
const [pokazowy, kalibracyjny, ...zbiory] = pilotaz
  ? await Promise.all((Object.keys(ZIARNA_PILOTAZU) as (keyof typeof ZIARNA_PILOTAZU)[]).map((z) => generujZbior(plan, z, ZIARNA_PILOTAZU[z])))
  : (['pokazowy', 'kalibracyjny', 'sprawdzajacy'] as const).map((z) => wczytajZbior(z, wczytajSkroty(planSha)));

const ocena = ocen({
  zamrozenie: null, progi: plan.progi, kalibracyjny: kalibracyjny!, zbiory: zbiory.map((zestaw) => ({ zestaw, sha256: sha256(FORMATY.json.zapisz(zestaw)) })),
  metody: [...metodyWzorcowe(zbiory[0]!), ...metodyBazowe(pokazowy!, zbiory[0]!), metodaGbr(pokazowy!, [kalibracyjny!, ...zbiory])],
});
const wynik = plik('wyniki', pilotaz ? 'pilotaz.json' : 'linie-bazowe.json');
zapisz(wynik, naJson(ocena));
wypisz(ocena, zbiory);
console.log(`\nZapisano ${wynik}`);

function wypisz({ wiersze, metody, zbiory: opisane }: Ocena, zestawy: Zestaw[]): void {
  opisane.forEach(({ zbior, liczba }, i) => {
    const { rekordy, losowanie } = zestawy[i]!;
    const kandydaci = losowanie.reduce((s, l) => s + l.kandydaci, 0);
    const odsetek = (warunek: (r: Zestaw['rekordy'][number]) => boolean) => `${((100 * rekordy.filter(warunek).length) / liczba).toFixed(1)}%`;
    console.log(`\n### ${zbior}, ${liczba} belek, odrzucono ${((100 * (kandydaci - liczba)) / kandydaci).toFixed(1)}% z ${kandydaci}, stal nie płynie ${odsetek((r) => r.stal_plynie === 0)}, zarysowane ${odsetek((r) => r.zarysowana === 1)}, w > 0,3 mm ${odsetek((r) => r.w_k_mm > 0.3)}, f > L/250 ${odsetek((r) => r.f_mm > r.l_eff_mm / 250)}\n`);
    console.log('| Stan | Metoda | MAPE | p95 | Niebezp. > 5% | Najgorszy | Średnie q | k | MAPE po k | Najgorszy po k | ns | Działania |');
    console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const w of WIELKOSCI) {
      for (const m of metody.filter((v) => v.rodzaj !== 'wzorzec' && v.wielkosci.includes(w))) {
        const [s, b] = (['srodkowa', 'bezpieczna'] as const).map((wersja) => wiersze.find((v) => v.zbior === zbior && v.metoda === m.id && v.wielkosc === w && v.wersja === wersja)!.miary) as [typeof wiersze[number]['miary'], typeof wiersze[number]['miary']];
        const naj = (v: typeof s) => (v.najgorszy ? v.najgorszy.odchylka.toFixed(0) : 'brak');
        console.log(`| ${OPIS_WIELKOSCI[w].nazwa} | ${m.nazwa} | ${[s.mape.toFixed(1), s.p95.toFixed(1), s.niebezpieczneOPonad5.toFixed(1), naj(s), s.sredniaQ.toFixed(2), m.k[w]!.toFixed(3), b.mape.toFixed(1), naj(b), m.czas?.mediana.toFixed(1) ?? '', m.zlozonosc?.dzialania ?? ''].join(' | ')} |`);
      }
    }
  });
  console.log('');
  for (const m of metody.filter((v) => v.rodzaj === 'wzorzec')) console.log(`${m.nazwa}: ${(m.czas!.mediana / 1000).toFixed(1)} µs na belkę`);
}

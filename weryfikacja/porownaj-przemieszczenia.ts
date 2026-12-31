/**
 * Porównuje metodę sił i przemieszczenia z pracy wirtualnej z rachunkiem z samej równowagi i całkowania liczbowego (`przemieszczenia.py`).
 *
 *   npx tsx weryfikacja/porownaj-przemieszczenia.ts
 *   npx tsx weryfikacja/porownaj-przemieszczenia.ts --uklad M013
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { wczytajUklad } from '@strzemie/dokumenty';
import { policzUklad, type WiezUkladu } from '@strzemie/uklady';
import { metodaSil, przemieszczenie, przygotujPrzemieszczenie, PRZYCZYNY, rownania, wspolczynnik, wyrazWolny, type Kierunek, type Przyczyna } from '@strzemie/metody';

/** Ułamek największej wartości tej wielkości w układzie. */
const TOLERANCJE = { 'δᵢₖ': 1e-4, 'wyrazy wolne': 1e-4, X: 1e-4, 'przemieszczenie punktu': 1e-4, 'to samo z twierdzenia redukcyjnego': 1e-4, 'stopień niewyznaczalności': 0 } as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Zadanie {
  id: string; stopien: number; uklad: unknown; zdjete: WiezUkladu[]; punkt: { pret: string; x: number; wezel?: string }; delta: number[][];
  przyczyny: Record<Przyczyna, { wolne: number[]; prawa: number[]; X: number[]; punkt: Partial<Record<Kierunek, number>> }>;
}
const dane = JSON.parse(readFileSync(new URL('./odniesienie/przemieszczenia.json', import.meta.url), 'utf8')) as { numpy: string; zadania: Zadanie[] };
const wybrany = process.argv.includes('--uklad') ? process.argv[process.argv.indexOf('--uklad') + 1] : undefined;
const wpisy: { wielkosc: Wielkosc; uklad: string; miejsce: string; silnik: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, uklad: string, miejsce: string, silnik: number, odniesienie: number, skala = 1) =>
  wpisy.push({ wielkosc, uklad, miejsce, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
const najwieksza = (t: readonly number[], najmniej: number) => t.reduce((m, v) => Math.max(m, Math.abs(v)), najmniej);

for (const z of dane.zadania.filter((q) => !wybrany || q.id === wybrany)) {
  const uklad = wczytajUklad(z.uklad);
  const wynik = policzUklad(uklad);
  if (!wynik.ok) { dodaj('stopień niewyznaczalności', z.id, wynik.uwagi[0]!.tresc, NaN, z.stopien); continue; }
  dodaj('stopień niewyznaczalności', z.id, '', wynik.wyznaczalnosc.stopien, z.stopien);
  if (z.stopien > 0) {
    const m = metodaSil(uklad, z.zdjete)!;
    // Nadliczbowe siły i momenty mają różne jednostki, więc każdy wyraz ma własną skalę z przekątnej.
    z.delta.forEach((w, i) => w.forEach((v, k) => dodaj('δᵢₖ', z.id, `${i + 1},${k + 1}`, wspolczynnik(m, i, k), v, Math.sqrt(z.delta[i]![i]! * z.delta[k]![k]!))));
    for (const p of PRZYCZYNY) {
      const o = z.przyczyny[p];
      const { X } = rownania(m, [p]);
      // Energia: ile wniosła największa nadliczbowa, w jednostkach przemieszczenia tej więzi.
      const energia = najwieksza(o.X.map((x, k) => x * Math.sqrt(z.delta[k]![k]!)), 1e-6);
      o.X.forEach((x, i) => {
        const wlasna = Math.sqrt(z.delta[i]![i]!);
        dodaj('wyrazy wolne', z.id, `${p}, ${i + 1}`, wyrazWolny(m, i, [p]), o.wolne[i]!, Math.max(najwieksza([o.wolne[i]!], 0), energia * wlasna));
        dodaj('X', z.id, `${p}, ${i + 1}`, X[i]!, x, energia / wlasna);
      });
    }
  }
  const punkt = z.punkt.wezel === undefined ? { pret: z.punkt.pret, x: z.punkt.x } : { wezel: z.punkt.wezel };
  for (const [wielkosc, zdjete] of [['przemieszczenie punktu', []], ['to samo z twierdzenia redukcyjnego', z.zdjete]] as const) {
    const zadanie = przygotujPrzemieszczenie(uklad, punkt, zdjete);
    if (!zadanie.ok) { dodaj(wielkosc, z.id, zadanie.uwagi[0]!.tresc, NaN, 0); continue; }
    for (const p of PRZYCZYNY) {
      const skladowe = Object.entries(z.przyczyny[p].punkt) as [Kierunek, number][];
      const skala = najwieksza(skladowe.map(([, v]) => v), 1e-5);
      for (const [k, v] of skladowe) dodaj(wielkosc, z.id, `${p}, ${k}`, przemieszczenie(zadanie, [p], k).razem, v, skala);
    }
  }
}

console.log(`\nMetoda sił i przemieszczenia: ${dane.zadania.length} układów, od wyznaczalnych do ${Math.max(...dane.zadania.map((z) => z.stopien))} razy niewyznaczalnych, numpy ${dane.numpy}`);
let zle = false;
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  if (w.length === 0) { zle ||= !wybrany; console.log(`${nazwa.padEnd(36)} BRAK PORÓWNANIA`); continue; }
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(5)}%`;
  console.log([nazwa.padEnd(36), String(w.length).padStart(5), jako(w[0]!.odchylka).padStart(12), `do ${jako(TOLERANCJE[nazwa])}`.padStart(13), String(poza.length).padStart(4), `${w[0]!.uklad} ${w[0]!.miejsce}: ${w[0]!.silnik.toPrecision(6)} i ${w[0]!.odniesienie.toPrecision(6)}`].join('  '));
}
process.exit(zle ? 1 : 0);

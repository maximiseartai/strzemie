/**
 * Miary oceny z research/07, rozdz. 6. Stosunek q = szacunek / wynik dokładny.
 * Udziały i błędy są w procentach. Percentyl to wartość o numerze ⌈p·n⌉ po posortowaniu, więc zawsze pochodzi od prawdziwej belki.
 */
import { z } from 'zod';
import type { Rekord } from './rekord.ts';
import { OPIS_WIELKOSCI, type Wielkosc } from './umowa.ts';

export const zMiary = z.strictObject({
  /** Belki, z których liczymy miary. Dla rysy tylko zarysowane. */
  liczba: z.number().int(),
  mape: z.number(),
  p50: z.number(),
  p95: z.number(),
  p99: z.number(),
  niebezpieczne: z.number(),
  niebezpieczneOPonad5: z.number(),
  /** Belka z największym błędem po niebezpiecznej stronie. `odchylka` = (q − 1)·100. null = żadna nie jest niebezpieczna. */
  najgorszy: z.strictObject({ id: z.string(), odchylka: z.number() }).nullable(),
  sredniaQ: z.number(),
  /** Odchylenie standardowe q przez średnią, %. */
  zmiennoscQ: z.number(),
  /** Tylko do porównania z literaturą. Bez progu. */
  r2: z.number(),
  /** Średnia |q − 1|·100 z wagą 3 po stronie niebezpiecznej. Według niej wybieramy najlepszą próbę. */
  kara: z.number(),
  /** Czy projektant podjąłby tę samą decyzję. Tylko rysa i ugięcie, na wszystkich belkach. */
  decyzja: z.strictObject({
    zgodna: z.number(),
    /** Algorytm przepuszcza belkę, której silnik nie przepuszcza. */
    blednieDobra: z.number(),
  }).nullable(),
  /** Tylko rysa: jak często algorytm trafnie mówi, czy belka w ogóle jest zarysowana. */
  zgodnoscZarysowania: z.number().nullable(),
});
export type Miary = z.infer<typeof zMiary>;

const WAGA_NIEBEZPIECZNA = 3;
/** Rekord ma 5 cyfr, więc różnica poniżej 0,005% to zaokrąglenie, a nie zawyżenie. */
const ZAOKRAGLENIE = 5e-5;

/** Granica, z którą projektant porównuje rysę i ugięcie, mm. */
const GRANICA: Partial<Record<Wielkosc, (r: Rekord) => number>> = { w_k_mm: () => 0.3, f_mm: (r) => r.l_eff_mm / 250 };

interface Para {
  id: string;
  dokladny: number;
  szacunek: number;
}

const srednia = (t: readonly number[]): number => t.reduce((s, v) => s + v, 0) / t.length;
const rosnaco = (t: readonly number[]): number[] => [...t].sort((a, b) => a - b);
export const percentyl = (posortowane: readonly number[], p: number): number => posortowane[Math.max(0, Math.ceil((p / 100) * posortowane.length - 1e-9) - 1)]!;
const udzial = <T>(t: readonly T[], warunek: (v: T) => boolean): number => (100 * t.filter(warunek).length) / t.length;

/** Belki, dla których stosunek q ma sens. Belka niezarysowana ma rysę 0 i ocenia się ją jako tak albo nie. */
const policzalne = (rekordy: readonly Rekord[], wielkosc: Wielkosc, szacunki: readonly number[]): Para[] =>
  rekordy.flatMap((r, i) => (r[wielkosc] > 0 ? [{ id: r.id, dokladny: r[wielkosc], szacunek: szacunki[i]! }] : []));

/** O ile q leży po niebezpiecznej stronie jedynki. Ujemne = po bezpiecznej. */
const niebezpiecznie = (wielkosc: Wielkosc, q: number): number => (OPIS_WIELKOSCI[wielkosc].niebezpieczne === 'zawyzenie' ? q - 1 : 1 - q);

export function policzMiary(rekordy: readonly Rekord[], wielkosc: Wielkosc, szacunki: readonly number[]): Miary {
  const pary = policzalne(rekordy, wielkosc, szacunki);
  if (pary.length === 0) throw new Error(`Zbiór nie ma belek z niezerową wielkością ${wielkosc}.`);
  const q = pary.map((p) => p.szacunek / p.dokladny);
  const nadmiar = q.map((v) => niebezpiecznie(wielkosc, v));
  const bledy = rosnaco(q.map((v) => Math.abs(v - 1) * 100));
  const sredniaQ = srednia(q);
  const sredniDokladny = srednia(pary.map((p) => p.dokladny));
  const najgorszy = nadmiar.reduce((a, v, i) => (v > nadmiar[a]! ? i : a), 0);
  const granica = GRANICA[wielkosc];
  const decyzje = granica && rekordy.map((r, i) => ({ dokladna: r[wielkosc] <= granica(r), szacowana: szacunki[i]! <= granica(r) }));
  return {
    liczba: pary.length,
    mape: srednia(bledy),
    p50: percentyl(bledy, 50),
    p95: percentyl(bledy, 95),
    p99: percentyl(bledy, 99),
    niebezpieczne: udzial(nadmiar, (v) => v > ZAOKRAGLENIE),
    niebezpieczneOPonad5: udzial(nadmiar, (v) => v > 0.05),
    najgorszy: nadmiar[najgorszy]! > ZAOKRAGLENIE ? { id: pary[najgorszy]!.id, odchylka: (q[najgorszy]! - 1) * 100 } : null,
    sredniaQ,
    zmiennoscQ: (100 * Math.sqrt(q.reduce((s, v) => s + (v - sredniaQ) ** 2, 0) / Math.max(1, q.length - 1))) / sredniaQ,
    r2: 1 - pary.reduce((s, p) => s + (p.szacunek - p.dokladny) ** 2, 0) / pary.reduce((s, p) => s + (p.dokladny - sredniDokladny) ** 2, 0),
    kara: srednia(nadmiar.map((v) => Math.abs(v) * 100 * (v > 0 ? WAGA_NIEBEZPIECZNA : 1))),
    decyzja: decyzje ? {
      zgodna: udzial(decyzje, (d) => d.dokladna === d.szacowana),
      blednieDobra: udzial(decyzje, (d) => d.szacowana && !d.dokladna),
    } : null,
    zgodnoscZarysowania: wielkosc === 'w_k_mm' ? udzial(rekordy.map((r, i) => (r.w_k_mm > 0) === (szacunki[i]! > 0)), Boolean) : null,
  };
}

/**
 * Współczynnik bezpieczeństwa ze zbioru kalibracyjnego. Na każde 200 belek pomijamy jedną, najgorszą, a pozostałe po przemnożeniu
 * są bezpieczne: dla nośności k = min(1; 1/q₁₉₉), dla rysy i ugięcia lustrzanie k = max(1; …).
 * Rysy oszacowanej na 0 żadne k nie naprawi, więc takie belki tu pomijamy, a w miarach zostają jako niebezpieczne.
 */
export function wspolczynnikK(rekordy: readonly Rekord[], wielkosc: Wielkosc, szacunki: readonly number[]): number {
  const q = rosnaco(policzalne(rekordy, wielkosc, szacunki).filter((p) => p.szacunek > 0).map((p) => p.szacunek / p.dokladny));
  if (q.length === 0) throw new Error(`Nie ma z czego policzyć współczynnika k dla ${wielkosc}.`);
  const pominiete = Math.floor(q.length / 200);
  return OPIS_WIELKOSCI[wielkosc].niebezpieczne === 'zawyzenie'
    ? Math.min(1, 1 / q[q.length - 1 - pominiete]!) : Math.max(1, 1 / q[pominiete]!);
}

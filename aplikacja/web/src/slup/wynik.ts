/** Rachunek słupa dla ekranu. Zależy tylko od dokumentu, więc jest zapamiętany razem z nim. */
import { nosnoscPrzySile, materialySlupa, policzSlup, zapasSlupa, type NosnoscPrzySile, type Plaszczyzna, type PunktMN, type Uwaga, type WynikZestawu, type ZapasSlupa } from '@strzemie/silnik';
import { policzSlupUkladu, type DlugoscWyboczeniowa, type ElementSlup, type SlupUkladu, type Uklad } from '@strzemie/uklady';
import { zSlupem } from '@strzemie/edycja/slup';

export interface PoliczonySlup {
  ok: true;
  /** Dokument, w którym słup jest elementem. */
  u: Uklad;
  e: ElementSlup;
  przyklad: boolean;
  s: SlupUkladu;
  zapas: ZapasSlupa;
}
export type WynikEkranu = PoliczonySlup | { ok: false; uwagi: Uwaga[] };

const pamiec = new WeakMap<Uklad, WynikEkranu>();
/** Ostatni pełny rachunek. Zmiana samych prętów nie rusza ramy ani długości wyboczeniowej, więc bierze z niego siły. */
let ostatni: PoliczonySlup | null = null;

export function wynikSlupa(uklad: Uklad, idPreta: string): WynikEkranu {
  const { u, e, przyklad } = zSlupem(uklad, idPreta);
  let w = pamiec.get(u);
  if (!w) pamiec.set(u, (w = policz(u, e, przyklad)));
  if (w.ok) ostatni = w;
  return w;
}

function policz(u: Uklad, e: ElementSlup, przyklad: boolean): WynikEkranu {
  const p = ostatni;
  if (p && tylkoZbrojenie(p, u, e)) {
    const dane = { ...p.s.dane, zbrojenie: e.zbrojenie };
    const wynik = policzSlup(dane);
    // Zdania o długości wyboczeniowej nie zależą od prętów.
    wynik.uwagi.unshift(...p.s.wynik.uwagi.filter((q) => q.pole.includes('wyboczenie')));
    return { ok: true, u, e, przyklad, s: { ...p.s, element: e, dane, wynik }, zapas: zapasSlupa(dane) };
  }
  const s = policzSlupUkladu(u, e.id);
  return s.ok ? { ok: true, u, e, przyklad, s, zapas: zapasSlupa(s.dane) } : s;
}
function tylkoZbrojenie({ u: a, e: x }: PoliczonySlup, b: Uklad, y: ElementSlup): boolean {
  if (x.id !== y.id || !(['wezly', 'prety', 'materialy', 'przekroje', 'przypadki', 'obciazenia', 'kombinacje', 'laczniki', 'ruchy', 'scinanie', 'obwiednia'] as const).every((k) => a[k] === b[k])) return false;
  const klucze = new Set([...Object.keys(x), ...Object.keys(y)] as (keyof ElementSlup)[]);
  return [...klucze].every((k) => k === 'zbrojenie' || x[k] === y[k]);
}

// ---------------------------------------------------------------- jeden zestaw na wykresie

export type Kierunek = Plaszczyzna | 'ukosnie';

/** Zestaw sił widziany w jednym kierunku. Momenty są dodatnie, gdy siła leży na prawo od osi albo bliżej patrzącego, kNm. */
export interface NaWykresie {
  N: number;
  M0: number;
  MEd: number;
  /** Nośność przy tej sile, po tej samej stronie co MEd. */
  MRd: number;
  wytezenie: number;
}

/** Wykres ma prawą stronę słupa po prawej, a silnik liczy moment, który tę stronę rozciąga. */
const naEkran = (M: number): number => -M + 0;

export function naWykresie(z: WynikZestawu, k: Kierunek): NaWykresie {
  const { N } = z.zestaw;
  if (k !== 'ukosnie') {
    const w = z.kierunki[k];
    return { N, M0: naEkran(w.M0), MEd: naEkran(w.MEd), MRd: naEkran(w.MRd), wytezenie: w.wytezenie };
  }
  const { MEd, MRdUkosny, wytezenie } = z.ukosne;
  return { N, M0: Math.hypot(z.kierunki.pion.M0, z.kierunki.bok.M0), MEd: Math.hypot(MEd.pion, MEd.bok), MRd: MRdUkosny, wytezenie };
}

/** Czy zginanie w obu kierunkach naraz szkodzi bardziej niż w każdym osobno. W smukłym słupie wystarczy do tego sam drugi rząd. */
export const razemGorzej = ({ kierunki: { pion, bok }, ukosne }: WynikZestawu): boolean => ukosne.wytezenie > 1.005 * Math.max(pion.wytezenie, bok.wytezenie);

/** Kierunek, w którym słupowi najbliżej do granicy, więc wykres mówi to samo co odpowiedź. */
export const najgorszyKierunek = (z: WynikZestawu): Kierunek => (razemGorzej(z) ? 'ukosnie' : z.kierunki.bok.wytezenie > z.kierunki.pion.wytezenie ? 'bok' : 'pion');

/** Kierunek momentu w osiach silnika: którą stronę rozciąga dodatni moment z ekranu. */
function wektorMomentu(z: WynikZestawu, k: Kierunek, znak: 1 | -1): [pion: number, bok: number] {
  if (k === 'pion') return [-znak, 0];
  if (k === 'bok') return [0, -znak];
  const { pion, bok } = z.ukosne.MEd;
  return [znak * pion, znak * bok];
}

const KROKI_UKOSNEJ = 40;
/** Brzeg nośności: zamknięta krzywa z silnika. Ukośną silnik liczy punkt po punkcie. */
export function krzywa({ s: { wynik, dane } }: Pick<PoliczonySlup, 's'>, z: WynikZestawu, k: Kierunek): PunktMN[] {
  if (k !== 'ukosnie') return wynik.krzywe[k].punkty.map((p) => ({ N: p.N, M: naEkran(p.M) }));
  const m = materialySlupa(dane, z.zestaw.sytuacja);
  const { punkty } = wynik.krzywe.pion;
  const [od, dokad] = [Math.min(...punkty.map((p) => p.N)), Math.max(...punkty.map((p) => p.N))];
  const galaz = (znak: 1 | -1) => Array.from({ length: KROKI_UKOSNEJ + 1 }, (_, i): PunktMN => {
    // Przy końcach krzywa skręca najszybciej, więc tam punkty stoją gęściej.
    const N = od + ((dokad - od) * (1 - Math.cos((Math.PI * i) / KROKI_UKOSNEJ))) / 2;
    return { N, M: znak * nosnoscPrzySile(wynik.geometria, m, N, ...wektorMomentu(z, k, znak)).MRd };
  });
  return [...galaz(1), ...galaz(-1).reverse()];
}

/** Przekrój na granicy nośności: gdzie leży oś obojętna i jak wydłużają się pręty. */
export interface StanNaGranicy {
  N: number;
  MRd: number;
  kat: number;
  opis: NonNullable<NosnoscPrzySile['opis']>;
}
export function naGranicy({ s: { wynik, dane } }: PoliczonySlup, z: WynikZestawu, k: Kierunek, N: number, znak: 1 | -1): StanNaGranicy | null {
  const { MRd, stan, opis } = nosnoscPrzySile(wynik.geometria, materialySlupa(dane, z.zestaw.sytuacja), N, ...wektorMomentu(z, k, znak));
  return stan && opis ? { N, MRd, kat: stan.kat, opis } : null;
}

// ---------------------------------------------------------------- wysokość słupa

/**
 * Moment obliczeniowy na dole, w środku i na górze słupa po stronie, która decyduje, kNm bez znaku. Norma podaje go w tych trzech miejscach: na końcach
 * z samą imperfekcją, a w środku z drugim rzędem. W słupie przechyłowym drugi rząd jest największy na bardziej wygiętym końcu.
 */
export function momentyNaWysokosci({ zestaw, kierunki }: WynikZestawu, q: Plaszczyzna, { stezony, wezly }: Pick<DlugoscWyboczeniowa, 'stezony' | 'wezly'>): [dol: number, srodek: number, gora: number] {
  const w = kierunki[q];
  const m = w.zImperfekcja[w.strona === 1 ? 0 : 1];
  const [wiekszy, mniejszy] = stezony ? [m.M02, m.M01] : [m.M0e + m.M2, m.M01];
  const wSrodku = stezony ? m.M0e + m.M2 : (m.M0e + m.M2 + m.M01) / 2;
  // Koniec, który obraca się swobodnie, nie dostaje momentu od wygięcia. We wsporniku cały drugi rząd jest więc przy podstawie.
  const [swobodnyDol, swobodnaGora] = stezony || !wezly ? [false, false] : wezly.konce.map((k) => !Number.isFinite(k.k));
  const naDole = swobodnyDol === swobodnaGora ? w.strona * zestaw[q].poczatek > w.strona * zestaw[q].koniec : swobodnaGora;
  return naDole ? [wiekszy, wSrodku, mniejszy] : [mniejszy, wSrodku, wiekszy];
}

/** Wykorzystanie nośności w tych samych trzech miejscach. Nigdzie nie jest mniejsze niż od samej siły i od najmniejszego mimośrodu. */
export function wytezenieNaWysokosci(z: WynikZestawu, dlugosci: Record<Plaszczyzna, Pick<DlugoscWyboczeniowa, 'stezony' | 'wezly'>>): [dol: number, srodek: number, gora: number] {
  const { kierunki, sila, ukosne, wytezenie } = z;
  const q = kierunki.bok.wytezenie > kierunki.pion.wytezenie ? 'bok' : 'pion';
  const w = kierunki[q];
  const MRd = Math.abs(w.MRd);
  if (MRd === 0 || !Number.isFinite(wytezenie)) return [wytezenie, wytezenie, wytezenie];
  const najmniej = Math.max(sila, w.zImperfekcja[w.strona === 1 ? 0 : 1].Mmin / MRd);
  // Zginanie w obie strony naraz podnosi wykorzystanie na całej wysokości.
  const razy = Math.max(1, ukosne.wytezenie / Math.max(w.wytezenie, 1e-9));
  return momentyNaWysokosci(z, q, dlugosci[q]).map((M) => Math.min(Math.max(najmniej, Math.abs(M) / MRd) * razy, wytezenie)) as [number, number, number];
}
export const miedzyTrzema = ([a, b, c]: readonly [number, number, number], t: number): number => a * (2 * t - 1) * (t - 1) + 4 * b * t * (1 - t) + c * t * (2 * t - 1);

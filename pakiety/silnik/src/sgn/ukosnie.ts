/**
 * Zginanie w dwóch płaszczyznach z siłą podłużną, wzdłuż całej belki. Każda stacja dostaje wytężenie z bryły nośności swojego przekroju
 * (`bryla.ts`) i największe momenty w kilkudziesięciu kierunkach, przesunięte o a_l tak samo jak zwykły wykres momentów.
 */
import type { Model, Sekcja } from '../model.ts';
import {
  betonUkosny, opiszStanGraniczny, punktGraniczny, stanWKierunku, type MaterialyGraniczne, type OpisStanuGranicznego, type PrzekrojUkosny, type PunktGraniczny,
} from '../przekroj/ukosnie.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { obwiedniaMomentow, wyszukiwarka, type Wyszukiwarka } from '../statyka/kombinacje.ts';
import { dlugotrwale } from '../sgu/reologia.ts';
import type { Analiza, Obwiednia, Tablica } from '../wyniki.ts';
import { brylaNosnosci, KIERUNKI, nosnoscWPionie, poziomySily, wytezenieObwiedni, wytezeniePunktu, type Bryla } from './bryla.ts';
import { mimosrodySciskania, type MimosrodyPlaszczyzny, type Sciskanie } from './sciskanie.ts';
import { fcd, fyd, type Strona } from './wspolne.ts';
import { przesun, sekcjaW } from './wzdluz.ts';
import { zakotwieniaGrup } from './zakotwienie.ts';
import { udzialZakotwienia } from './zginanie.ts';
import { cyframiZKropka } from '../zapis.ts';

/** Mniejsza siła podłużna to zaokrąglenie, kN. */
const PROG_N = 1e-6;

/** Obciążenie jednej stacji, kN i kNm. */
export interface Skutek {
  N: number;
  M: number;
  Mbok: number;
}

export interface ZakresSily {
  readonly min: number;
  readonly max: number;
}

/** Układ obciążeń, który decyduje o zginaniu w stacji, i stan graniczny przekroju w tym samym kierunku. */
export interface Miarodajny {
  /** Skutek razem z dodatkami od ściskania. */
  skutek: Skutek;
  /** Skutek samych obciążeń w tym układzie. */
  odObciazen: Skutek;
  /** Stacja, z której pochodzi, przesunięta najwyżej o a_l. */
  stacja: number;
  mnozniki: Float64Array;
  stan: PunktGraniczny | null;
  opis: OpisStanuGranicznego | null;
}

export interface ZginanieUkosne {
  sciskanie: Sciskanie | null;
  zakresSily: ZakresSily | null;
  krzywe: Analiza['krzywe'];
  /** Wytężenie w każdej stacji. @param al przesunięcie wykresu momentów w stacji, mm */
  policz(al: (i: number) => number): Tablica;
  /** Wytężenie w stacji przy jednym, konkretnym skutku. */
  wytezenie(i: number, s: Skutek): number;
  /** Nośność na sam moment w pionie, przy najgorszej sile podłużnej w tej stacji, kNm. */
  wPionie(i: number, strona: Strona): number;
  /** Ile razy krótsze jest ramię sił przez siłę ściskającą, najwyżej 1. */
  skrocenieRamienia(i: number, strona: 'dol' | 'gora' | 'przod' | 'tyl'): number;
  /** Najmniejsza i największa siła podłużna w stacji, kN. */
  sila(i: number): { min: number; max: number };
  /** Układ obciążeń, który daje wytężenie w stacji. */
  miarodajny(i: number, al: number): Miarodajny;
}

const KROK = (2 * Math.PI) / KIERUNKI;
const CWIARTKA = KIERUNKI / 4;
const COS = Float64Array.from({ length: KIERUNKI }, (_, k) => (k % CWIARTKA === 0 ? [1, 0, -1, 0][k / CWIARTKA]! : Math.cos(k * KROK)));
const SIN = Float64Array.from({ length: KIERUNKI }, (_, k) => (k % CWIARTKA === 0 ? [0, 1, 0, -1][k / CWIARTKA]! : Math.sin(k * KROK)));

export const materialyGraniczne = (model: Model): MaterialyGraniczne => {
  const { beton: { epsC2, epsCu2, n }, stal: { Es } } = model;
  return { fcd: fcd(model), epsC2, epsCu2, n, fyd: fyd(model), Es };
};

/** @param grupy które grupy prętów liczyć. Brak = wszystkie. */
export function przekrojUkosny(model: Model, sekcja: Sekcja, grupy?: (indeks: number) => boolean): PrzekrojUkosny {
  const { yc, zc } = model.geometria;
  return {
    ...betonUkosny(model.geometria),
    prety: sekcja.prety.flatMap((p) => (grupy && !grupy(p.indeksGrupy) ? [] : [{
      y: p.y - yc, z: p.z - zc, As: p.As, trzymany: sekcja.strzemiona !== null && sekcja.strzemiona.rozstaw <= 15 * p.srednica,
    }])),
  };
}

/** Przekroje, z których składa się nośność stacji. W strefie zakotwienia pręt przenosi tylko część siły, więc są tam dwa lub więcej. */
interface Skladowa {
  bryla: Bryla;
  waga: number;
}

export interface PrzekrojBelki {
  readonly x: number;
  readonly sekcja: Sekcja;
}

function skladoweW(model: Model, { x, sekcja }: PrzekrojBelki, lbd: readonly number[], bryla: (sekcja: Sekcja, grupy: ReadonlySet<number>) => Bryla): readonly Skladowa[] {
  const grupy = [...new Set(sekcja.prety.map((p) => p.indeksGrupy))];
  const udzialy = new Map(grupy.map((g) => [g, udzialZakotwienia(model.kawalki[g]!, lbd[g]!, x)]));
  // Suma bezpiecznych stanów z wagami jest bezpieczna: siła w każdym pręcie nie przekracza wtedy tej części, którą on tu przenosi.
  const progi = [...new Set(udzialy.values())].filter((u) => u > 0).sort((a, b) => b - a);

  if (progi.length === 0) return [{ waga: 1, bryla: bryla(sekcja, new Set()) }];

  return progi.map((u, k) => ({ waga: u - (progi[k + 1] ?? 0), bryla: bryla(sekcja, new Set(grupy.filter((g) => udzialy.get(g)! >= u))) }));
}

/** Nośności wzdłuż jednego promienia dodają się z wagami, więc wytężenia łączą się przez odwrotności. */
function przezSkladowe(czesci: readonly Skladowa[], u: (b: Bryla) => number): number {
  const [pierwsza] = czesci;

  if (pierwsza && czesci.length === 1 && pierwsza.waga === 1) return u(pierwsza.bryla);
  const nosnosc = czesci.reduce((suma, { bryla: b, waga }) => suma + waga / u(b), 0);

  return nosnosc > 0 ? 1 / nosnosc : Infinity;
}

export function wytezenieW(model: Model, przekroj: PrzekrojBelki, materialy: MaterialyGraniczne, { N, M, Mbok }: Skutek, zakresSily: ZakresSily | null): number {
  const poziomy = poziomySily(zakresSily, model.geometria.A, materialy.fcd);
  const bryla = (sekcja: Sekcja, grupy: ReadonlySet<number>): Bryla => brylaNosnosci(przekrojUkosny(model, sekcja, (g) => grupy.has(g)), materialy, poziomy, model.przestrzen?.trzymana === true);

  return przezSkladowe(skladoweW(model, przekroj, zakotwieniaGrup(model), bryla), (b) => wytezeniePunktu(b, N, M, Mbok));
}

export function stanPrzyWytezeniu(model: Model, sekcja: Sekcja, materialy: MaterialyGraniczne, skutek: Skutek, wytezenie: number): PunktGraniczny | null {
  const p = przekrojUkosny(model, sekcja);
  const trzymana = model.przestrzen?.trzymana === true;
  const mnoznik = wytezenie > 0 && Number.isFinite(wytezenie) ? 1 / wytezenie : 1;
  const cel = { N: skutek.N * 1e3 * mnoznik, M: skutek.M * 1e6, Mbok: trzymana ? 0 : skutek.Mbok * 1e6 };

  if (p.prety.length === 0 || (cel.M === 0 && cel.Mbok === 0)) return null;

  if (!trzymana) return stanWKierunku(p, materialy, cel);

  return wZakresie(p, materialy, cel.N) ? punktGraniczny(p, materialy, cel.N, cel.M >= 0 ? 0 : Math.PI) : null;
}

export function pelzanieEfektywne(model: Model, przypadki: readonly Przypadek[], { Mmin, Mmax }: Pick<Obwiednia, 'Mmin' | 'Mmax'>): number {
  const quasi = obwiedniaMomentow(model, przypadki, 'quasiStala');
  const naj = (a: Tablica, b: Tablica) => a.reduce((m, v, i) => Math.max(m, Math.abs(v), Math.abs(b[i]!)), 0);
  const M = naj(Mmin, Mmax);

  return dlugotrwale(model).phi * (M > 0 ? Math.min(1, naj(quasi.min, quasi.max) / M) : 1);
}

export function sciskanieBelki(model: Model, przypadki: readonly Przypadek[], obwiednia: Obwiednia): Sciskanie | null {
  const N = obwiednia.N?.min;

  return N?.some((v) => v < -PROG_N) ? mimosrodySciskania(model, N.map((v) => (v < -PROG_N ? v : 0)), pelzanieEfektywne(model, przypadki, obwiednia)) : null;
}

function bezSladowych(momenty: readonly Tablica[]): readonly Tablica[] {
  const prog = 1e-9 * momenty.reduce((m, t) => t.reduce((a, v) => Math.max(a, v), m), 0);

  return momenty.map((t) => t.map((v) => (Math.abs(v) < prog ? 0 : v)));
}

export function przygotujZginanie(model: Model, obwiednia: Obwiednia, przypadki: readonly Przypadek[], lbd: readonly number[]): ZginanieUkosne {
  const { x, geometria, projekt, przestrzen } = model;
  const n = x.length;
  const trzymana = przestrzen!.trzymana;
  const materialy = materialyGraniczne(model);
  const { N } = obwiednia;
  const zakresN = N && { min: Math.min(...N.min), max: Math.max(...N.max) };
  const zSila = zakresN !== null && zakresN !== undefined && (zakresN.min < -PROG_N || zakresN.max > PROG_N);
  const zakresSily = zSila ? { min: Math.min(0, zakresN.min), max: Math.max(0, zakresN.max) } : null;
  const poziomy = poziomySily(zakresSily, geometria.A, materialy.fcd);
  const sila = (i: number) => (zSila ? { min: N!.min[i]!, max: N!.max[i]! } : { min: 0, max: 0 });

  const bryly = new Map<string, Bryla>();
  const kluczSekcji = (sekcja: Sekcja, grupy: ReadonlySet<number>) =>
    `${[...grupy].sort((a, b) => a - b).join()}/${sekcja.strzemiona ? [...grupy].map((g) => Number(sekcja.strzemiona!.rozstaw <= 15 * projekt.zbrojenie.prety[g]!.srednica)).join('') : '-'}`;
  const bryla = (sekcja: Sekcja, grupy: ReadonlySet<number>): Bryla => {
    const klucz = kluczSekcji(sekcja, grupy);
    let b = bryly.get(klucz);
    if (!b) bryly.set(klucz, (b = brylaNosnosci(przekrojUkosny(model, sekcja, (g) => grupy.has(g)), materialy, poziomy, trzymana)));
    return b;
  };
  const pelne = model.sekcje.map((s) => [{ waga: 1, bryla: bryla(s, new Set(s.prety.map((p) => p.indeksGrupy))) }]);
  const skladowe = Array.from(x, (xi, i) => skladoweW(model, { x: xi, sekcja: sekcjaW(model, i) }, lbd, bryla));
  const polacz = (i: number, u: (b: Bryla) => number): number => przezSkladowe(skladowe[i]!, u);

  let szukaj: Wyszukiwarka | undefined;
  const wyszukaj = () => (szukaj ??= wyszukiwarka(model, przypadki, 'sgn'));

  const sciskanie = sciskanieBelki(model, przypadki, obwiednia);

  /** Największy moment w każdym kierunku, jeszcze bez przesunięcia o a_l. */
  const wKierunkach = (): Tablica[] => {
    const { bok } = obwiednia;
    const wynik: Tablica[] = Array.from({ length: KIERUNKI });
    const ukosne = Array.from({ length: KIERUNKI / 2 }, (_, k) => k).filter((k) => k !== 0 && k !== CWIARTKA);
    const zakresy = bok ? wyszukaj().zakresyKierunkow(ukosne.map((k) => [COS[k]!, SIN[k]!])) : [];
    for (let k = 0; k < KIERUNKI / 2; k++) {
      const c = COS[k]!;
      let zakres;
      if (!bok) {
        zakres = c >= 0 ? { max: obwiednia.Mmax.map((v) => c * v), min: obwiednia.Mmin.map((v) => c * v) } : { max: obwiednia.Mmin.map((v) => c * v), min: obwiednia.Mmax.map((v) => c * v) };
      } else if (k === 0) zakres = { min: obwiednia.Mmin, max: obwiednia.Mmax };
      else if (k === CWIARTKA) zakres = { min: bok.Mmin, max: bok.Mmax };
      else zakres = zakresy[ukosne.indexOf(k)]!;
      wynik[k] = zakres.max;
      wynik[k + KIERUNKI / 2] = zakres.min.map((v) => -v);
    }
    return wynik;
  };
  let kierunkowe: Tablica[] | undefined;

  /** Moment, który dokłada ściskanie w danym kierunku, i najmniejszy moment, który trzeba przyjąć. */
  const odSciskania = (i: number, N0: number, c: number, s: number): { dodatek: number; najmniej: number } => {
    const Nc = Math.max(0, -N0);
    if (!sciskanie || Nc <= PROG_N) return { dodatek: 0, najmniej: 0 };
    const { pion, bok } = sciskanie;
    const [ac, as] = [Math.abs(c), Math.abs(s)];
    return {
      // Drugi rząd działa w obu płaszczyznach naraz, a odchyłkę wykonania bierzemy w jednej, tej gorszej, 5.8.9(2).
      dodatek: Nc * (ac * pion.e2[i]! + (bok ? as * bok.e2[i]! : 0) + Math.max(ac * pion.ei[i]!, bok ? as * bok.ei[i]! : 0)),
      najmniej: Nc * Math.max(ac * pion.e0, bok ? as * bok.e0 : 0),
    };
  };

  const zeSciskaniem = (momenty: readonly Tablica[], N0: (i: number) => number): readonly Tablica[] => (sciskanie ? momenty.map((t, k) => t.map((M, i) => {
    const { dodatek, najmniej } = odSciskania(i, N0(i), COS[k]!, SIN[k]!);

    return Math.max(M + dodatek, najmniej);
  })) : momenty);

  const zginanie: ZginanieUkosne = {
    sciskanie,
    zakresSily,
    krzywe: trzymana ? null : pelne.flatMap(([b], sekcja) => b!.bryla.krzywe.map((k) => ({ sekcja, N: k.N, punkty: k.punkty.map(([M, B]): [number, number] => [M, B]) }))),
    sila,
    policz(al) {
      const surowe = (kierunkowe ??= wKierunkach());
      const momenty: Tablica[] = Array.from({ length: KIERUNKI });
      for (let k = 0; k < KIERUNKI / 2; k++) {
        // Bez zginania w bok każdy kierunek to ten sam wykres razy cosinus.
        const { Mmin, Mmax } = !obwiednia.bok && k > 0 ? { Mmin: null, Mmax: null } : przesun(x, { Mmin: surowe[k + KIERUNKI / 2]!.map((v) => -v), Mmax: surowe[k]! }, al);
        const c = COS[k]!;
        momenty[k] = Mmax ?? momenty[c >= 0 ? 0 : KIERUNKI / 2]!.map((v) => Math.abs(c) * v);
        momenty[k + KIERUNKI / 2] = Mmin ? Mmin.map((v) => -v) : momenty[c >= 0 ? KIERUNKI / 2 : 0]!.map((v) => Math.abs(c) * v);
      }

      const przyMin = bezSladowych(zeSciskaniem(momenty, (i) => sila(i).min));
      const przyMax = sciskanie ? bezSladowych(zeSciskaniem(momenty, (i) => sila(i).max)) : przyMin;

      return Float64Array.from({ length: n }, (_, i) => {
        const { min, max } = sila(i);

        return polacz(i, (b) => Math.max(wytezenieObwiedni(b, [min, min], przyMin, i), min === max ? 0 : wytezenieObwiedni(b, [max, max], przyMax, i)));
      });
    },
    wytezenie: (i, s) => polacz(i, (b) => wytezeniePunktu(b, s.N, s.M, s.Mbok)),
    wPionie(i, strona) {
      const { min, max } = sila(i);
      const znak = strona === 'dol' ? 1 : -1;
      return Math.min(...[min, max].map((N0) => skladowe[i]!.reduce((s, { bryla: b, waga }) => s + waga * nosnoscWPionie(b, N0, znak), 0)));
    },
    skrocenieRamienia(i, strona) {
      const { min } = sila(i);
      if (min >= -PROG_N) return 1;
      const klucz = `${model.sekcjaStacji[i]}/${strona}/${cyframiZKropka(min, 6)}`;
      let r = ramiona.get(klucz);
      if (r === undefined) {
        const p = przekrojUkosny(model, sekcjaW(model, i));
        const kat = { dol: 0, przod: Math.PI / 2, gora: Math.PI, tyl: -Math.PI / 2 }[strona];
        const z = (N0: number) => opiszStanGraniczny(p, materialy, punktGraniczny(p, materialy, N0 * 1e3, kat)).z;
        ramiona.set(klucz, (r = Math.min(1, z(min) / z(0))));
      }
      return r;
    },
    miarodajny(i, al) {
      const { bok } = obwiednia;
      const { min, max } = sila(i);
      const surowe = (kierunkowe ??= wKierunkach());
      // Szukamy kierunku i miejsca, w którym układ obciążeń wychodzi najgorzej. Wystarczy sprawdzić wszystkie kierunki w zasięgu a_l.
      const skutki = new Float64Array(przypadki.length);
      let naj: Miarodajny | undefined;
      let najU = -1;
      for (let k = 0; k < KIERUNKI; k++) {
        if (!bok && k % (KIERUNKI / 2) !== 0) continue;
        const [c, s] = [COS[k]!, SIN[k]!];
        let j = i;
        for (let q = 0; q < n; q++) if (Math.abs(x[q]! - x[i]!) * 1000 <= al + 1e-6 && surowe[k]![q]! > surowe[k]![j]! * (1 + 1e-12)) j = q;
        for (let nr = 0; nr < przypadki.length; nr++) {
          const { M, bok: wBok } = przypadki[nr]!.sily;
          skutki[nr] = c * M[j]! + (wBok ? s * wBok.M[j]! : 0);
        }
        const mnozniki = new Float64Array(przypadki.length);
        wyszukaj().uklad(skutki, mnozniki);
        let [M, Mbok] = [0, 0];
        for (let nr = 0; nr < przypadki.length; nr++) {
          const m = mnozniki[nr]!;
          if (m === 0) continue;
          M += m * przypadki[nr]!.sily.M[j]!;
          Mbok += m * (przypadki[nr]!.sily.bok?.M[j] ?? 0);
        }
        for (const N0 of min === max ? [min] : [min, max]) {
          const odObciazen = { N: N0, M, Mbok };
          const skutek = zDodatkami(odObciazen, i);
          const u = zginanie.wytezenie(i, skutek);
          if (!naj || u > najU) [najU, naj] = [u, { skutek, odObciazen, stacja: j, mnozniki, stan: null, opis: null }];
        }
      }
      const stan = stanPrzyWytezeniu(model, sekcjaW(model, i), materialy, naj!.skutek, najU);

      return { ...naj!, stan, opis: stan && opiszStanGraniczny(przekrojUkosny(model, sekcjaW(model, i)), materialy, stan) };
    },
  };
  const ramiona = new Map<string, number>();

  /** Dodatki od ściskania w tej płaszczyźnie, w której razem z obciążeniem szkodzą najbardziej. */
  function zDodatkami(s: Skutek, i: number): Skutek {
    if (!sciskanie || s.N >= 0) return s;
    const { pion, bok } = sciskanie;
    const Nc = -s.N;
    const z = (M: number, p: MimosrodyPlaszczyzny | null, odchylka: boolean): number =>
      (p ? (M < 0 ? -1 : 1) * Math.max(Math.abs(M) + Nc * (p.e2[i]! + (odchylka ? p.ei[i]! : 0)), odchylka ? Nc * p.e0 : 0) : M);
    const warianty = [
      { N: s.N, M: z(s.M, pion, true), Mbok: z(s.Mbok, bok, false) },
      ...(bok ? [{ N: s.N, M: z(s.M, pion, false), Mbok: z(s.Mbok, bok, true) }] : []),
    ];
    return warianty.reduce((a, b) => (zginanie.wytezenie(i, b) > zginanie.wytezenie(i, a) ? b : a));
  }
  return zginanie;
}

const wZakresie = (p: PrzekrojUkosny, m: MaterialyGraniczne, N: number): boolean => {
  const Fs = p.prety.reduce((s, q) => s + q.As * m.fyd, 0);
  return N < Fs * (1 - 1e-9) && N > -(m.fcd * p.A);
};

/** Wypadkowa obu momentów. W belce trzymanej przez strop liczy się tylko moment w pionie. */
export const wypadkowy = ({ M, Mbok }: Skutek): number => (Mbok === 0 ? Math.abs(M) : Math.hypot(M, Mbok));

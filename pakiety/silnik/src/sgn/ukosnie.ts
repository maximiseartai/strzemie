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
import { opisUkladu } from '../statyka/opis-ukladu.ts';
import { dlugotrwale } from '../sgu/reologia.ts';
import type { Analiza, Krok, Obwiednia, Tablica } from '../wyniki.ts';
import { brylaNosnosci, KIERUNKI, nosnoscWPionie, poziomySily, wytezenieObwiedni, wytezeniePunktu, type Bryla } from './bryla.ts';
import { mimosrodySciskania, opiszMimosrody, type MimosrodyPlaszczyzny, type Sciskanie } from './sciskanie.ts';
import { taSama } from '../co-zmienia.ts';
import { Liczba } from '../liczba.ts';
import { krokRamienia, krokSilyWPretach } from './kroki-ramienia.ts';
import { fcd, fyd, tex, type Strona } from './wspolne.ts';
import { przesun, sekcjaW } from './wzdluz.ts';
import { udzialZakotwienia } from './zginanie.ts';
import { zeSladu } from './zrodla.ts';
import { cyframiZKropka } from '../zapis.ts';

/** Mniejsza siła podłużna to zaokrąglenie, kN. */
const PROG_N = 1e-6;

/** Obciążenie jednej stacji, kN i kNm. */
export interface Skutek {
  N: number;
  M: number;
  Mbok: number;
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
  const poziomy = poziomySily(zSila ? { min: Math.min(0, zakresN.min), max: Math.max(0, zakresN.max) } : null, geometria.A, materialy.fcd);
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
  const skladowe: Skladowa[][] = Array.from(x, (xi, i) => {
    const nr = model.sekcjaStacji[i]!;
    const sekcja = model.sekcje[nr]!;
    const grupy = [...new Set(sekcja.prety.map((p) => p.indeksGrupy))];
    const udzialy = new Map(grupy.map((g) => [g, udzialZakotwienia(model.kawalki[g]!, lbd[g]!, xi)]));
    if (grupy.every((g) => udzialy.get(g) === 1)) return pelne[nr]!;
    // Suma bezpiecznych stanów z wagami jest bezpieczna: siła w każdym pręcie nie przekracza wtedy tej części, którą on tu przenosi.
    const progi = [...new Set(udzialy.values())].filter((u) => u > 0).sort((a, b) => b - a);
    if (progi.length === 0) return [{ waga: 1, bryla: bryla(sekcja, new Set()) }];
    return progi.map((u, k) => ({ waga: u - (progi[k + 1] ?? 0), bryla: bryla(sekcja, new Set(grupy.filter((g) => udzialy.get(g)! >= u))) }));
  });
  /** Nośności wzdłuż jednego promienia dodają się z wagami, więc wytężenia łączą się przez odwrotności. */
  const polacz = (i: number, u: (b: Bryla) => number): number => {
    const czesci = skladowe[i]!;
    if (czesci.length === 1 && czesci[0]!.waga === 1) return u(czesci[0]!.bryla);
    let nosnosc = 0;
    for (const { bryla: b, waga } of czesci) nosnosc += waga / u(b);
    return nosnosc > 0 ? 1 / nosnosc : Infinity;
  };

  let szukaj: Wyszukiwarka | undefined;
  const wyszukaj = () => (szukaj ??= wyszukiwarka(model, przypadki, 'sgn'));

  const fiEf = (): number => {
    const quasi = obwiedniaMomentow(model, przypadki, 'quasiStala');
    const naj = (a: Tablica, b: Tablica) => a.reduce((m, v, i) => Math.max(m, Math.abs(v), Math.abs(b[i]!)), 0);
    const M = naj(obwiednia.Mmin, obwiednia.Mmax);
    return dlugotrwale(model).phi * (M > 0 ? Math.min(1, naj(quasi.min, quasi.max) / M) : 1);
  };
  const sciskanie = zSila && zakresN.min < -PROG_N ? mimosrodySciskania(model, N!.min.map((v) => (v < -PROG_N ? v : 0)), fiEf()) : null;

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
      const { skutek } = naj!;
      const p = przekrojUkosny(model, sekcjaW(model, i));
      const mnoznik = najU > 0 && Number.isFinite(najU) ? 1 / najU : 1;
      const cel = { N: skutek.N * 1e3 * mnoznik, M: skutek.M * 1e6, Mbok: trzymana ? 0 : skutek.Mbok * 1e6 };
      const stan = p.prety.length === 0 || (cel.M === 0 && cel.Mbok === 0) ? null
        : trzymana ? wZakresie(p, materialy, cel.N) ? punktGraniczny(p, materialy, cel.N, cel.M >= 0 ? 0 : Math.PI) : null
          : stanWKierunku(p, materialy, cel);
      return { ...naj!, stan, opis: stan && opiszStanGraniczny(p, materialy, stan) };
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

/** Kroki obliczeń w miejscu miarodajnym. `wytezenie` to wynik z krzywej nośności, ten sam, który pokazuje wykres. */
export function opiszZginanie(
  model: Model, zginanie: ZginanieUkosne, przypadki: readonly Przypadek[], i: number, m: Miarodajny, wytezenie: number, al: number, slad: Krok[],
): void {
  const { skutek: { N, M, Mbok }, odObciazen, stan, opis } = m;
  const zBoku = model.przestrzen!.bok;
  const [y, z] = zBoku || (Mbok !== 0) ? [',y', ',z'] : ['', ''];
  const okno = `z odcinka ${tex(al, 0)} mm w obie strony od przekroju, bo ukośna rysa przenosi rozciąganie o a_l`;
  const sumaM = (f: (p: Przypadek) => number) => przypadki.flatMap((p, nr) => (Math.abs(m.mnozniki[nr]! * f(p)) > 1e-9 ? [String.raw`${tex(m.mnozniki[nr]!, 3)} \cdot (${tex(f(p), 2)})`] : [])).join(' + ') || '0';
  slad.push({
    symbol: `M_{Ed${y}}`, punkt: '9.2.1.3(2)', jednostka: 'kNm', wynik: odObciazen.M,
    opis: `Moment w pionie w układzie, który decyduje, ${okno}. ${opisUkladu(model, przypadki, m.mnozniki)}`,
    wzor: String.raw`M_{Ed${y}} = \sum \gamma \cdot M_k`, podstawienie: sumaM((p) => p.sily.M[m.stacja]!),
  });
  if (zBoku) {
    slad.push({
      symbol: 'M_{Ed,z}', punkt: '9.2.1.3(2)', jednostka: 'kNm', wynik: odObciazen.Mbok,
      opis: 'Moment w bok w tym samym układzie i miejscu. Dodatni rozciąga przednią stronę belki.',
      wzor: String.raw`M_{Ed,z} = \sum \gamma \cdot M_{k,z}`, podstawienie: sumaM((p) => p.sily.bok?.M[m.stacja] ?? 0),
    });
  }
  if (N !== 0) {
    slad.push({
      symbol: 'N_{Ed}', punkt: '6.1(1)', jednostka: 'kN', wynik: N,
      opis: `Siła podłużna. ${N > 0 ? 'Dodatnia rozciąga belkę, więc zabiera część nośności prętów.' : 'Ujemna ściska belkę. Do pewnej wielkości to pomaga, bo odciąża pręty.'}`,
      wzor: String.raw`N_{Ed} = \sum \gamma \cdot N_k`, podstawienie: tex(N, 2),
    });
  }
  if (zginanie.sciskanie && N < 0) {
    for (const [p, plaszczyzna] of [[zginanie.sciskanie.pion, 'pion'], [zginanie.sciskanie.bok, 'bok']] as const) {
      if (!p) continue;
      opiszMimosrody(model, p, i, -N, slad);
      const [calkowity, od, os] = plaszczyzna === 'pion' ? [M, odObciazen.M, 'y'] : [Mbok, odObciazen.Mbok, 'z'];
      if (Math.abs(calkowity - od) > 1e-9) {
        slad.push({
          symbol: `M_{Ed,${os},razem}`, punkt: '5.2(7), 5.8.8.2(1) (5.31), 6.1(4)', jednostka: 'kNm', wynik: calkowity,
          opis: `Moment ${plaszczyzna === 'pion' ? 'w pionie' : 'w bok'} razem z odchyłką wykonania i drugim rzędem, nie mniejszy niż od najmniejszego mimośrodu ${tex(p.e0 * 1000, 0)} mm.`,
          wzor: String.raw`\max(|M_{Ed}| + N_{Ed} \cdot e_i + M_2; N_{Ed} \cdot e_0)`,
          podstawienie: String.raw`\max(${tex(Math.abs(od), 2)} + ${tex(-N, 2)} \cdot ${tex(p.ei[i]!, 4)} + ${tex(-N * p.e2[i]!, 2)}; ${tex(-N, 2)} \cdot ${tex(p.e0, 4)})`,
        });
      }
    }
  }
  fcd(model, slad);
  fyd(model, slad);
  if (stan && opis) {
    const stopnie = (stan.kat * 180) / Math.PI;
    const katOsi = ((((stopnie + 90) % 180) + 180) % 180) - 90;
    if (zBoku) {
      slad.push({
        symbol: String.raw`\alpha`, punkt: '6.1(2)', jednostka: '°', wynik: katOsi,
        opis: 'Pochylenie osi obojętnej do poziomu. Tak ustawia się ona wtedy, gdy przekrój wyczerpuje się pod momentem o tym kierunku. Zwykle pochyla się dużo mocniej niż sam moment.',
        wzor: String.raw`\frac{M_{Rd,z}(\alpha)}{M_{Rd,y}(\alpha)} = \frac{M_{Ed,z}}{M_{Ed,y}}`, podstawienie: String.raw`\frac{${tex(stan.Mbok / 1e6, 2)}}{${tex(stan.M / 1e6, 2)}} = \frac{${tex(Mbok, 2)}}{${tex(M, 2)}}`,
      });
    }
    if (Number.isFinite(opis.x)) {
      slad.push({
        symbol: 'x', punkt: '6.1(2), 3.1.7(1)', jednostka: 'mm', wynik: opis.x,
        opis: `Wysokość strefy ściskanej, mierzona prostopadle do osi obojętnej. Siła ściskająca równoważy ${stan.N === 0 ? 'rozciągane pręty' : 'pręty i siłę podłużną'}, kN.`,
        wzor: String.raw`F_c(x) = F_s(x)${stan.N === 0 ? '' : ' - N'}`, podstawienie: `${tex(opis.Fc / 1e3)} = ${tex(opis.Fs / 1e3)}${stan.N === 0 ? '' : ` - (${tex(stan.N / 1e3)})`}`,
      });
    }
    slad.push({
      symbol: String.raw`\varepsilon_{s1}`, punkt: '6.1(3)', jednostka: '‰', wynik: opis.epsStali * 1e3,
      opis: opis.epsStali >= fyd(model) / model.stal.Es ? 'Odkształcenie najbardziej rozciąganego pręta. Stal płynie, zanim beton się zmiażdży.'
        : 'Odkształcenie najdalszego pręta. Stal nie osiąga granicy plastyczności, więc beton miażdży się pierwszy, bez ostrzeżenia.',
      wzor: String.raw`\varepsilon_{s1} = \varepsilon_c \cdot \frac{d_1 - x}{x}`,
      podstawienie: Number.isFinite(opis.x) ? String.raw`${tex(-opis.epsBetonu * 1e3, 2)} \cdot \frac{${tex(opis.d1)} - ${tex(opis.x)}}{${tex(opis.x)}}` : tex(opis.epsStali * 1e3, 2),
    });
    const { rozciaganie: r, sciskanie: s, Fs, Fc } = opis;

    if (Fs > 0) {
      const stanGraniczny = [zeSladu(slad, String.raw`\varepsilon_{s1}`)];
      const sigma = Fs / opis.AsRozciagane_mm2;
      const granica = zeSladu(slad, 'f_{yd}');
      const naprezenie = taSama(sigma, granica.wartosc) ? granica : Liczba.zRachunku('Naprężenie w rozciąganych prętach', sigma, 'MPa', stanGraniczny);
      const [gdzieR, gdzieS] = ([['Środek rozciągania', r], ['Środek ściskania', s]] as const).map(([nazwa, q]) => ({ y: Liczba.zRachunku(`${nazwa} w pionie`, q.y, 'mm', stanGraniczny), z: Liczba.zRachunku(`${nazwa} w bok`, q.z, 'mm', stanGraniczny) }));

      slad.push(krokSilyWPretach(Fs / 1e3, Liczba.zRachunku('Pole rozciąganych prętów', opis.AsRozciagane_mm2, 'mm²', stanGraniczny), naprezenie), krokRamienia(gdzieR!, gdzieS!));
    }

    slad.push({
      symbol: `M_{Rd${y}}`, punkt: '6.1', jednostka: 'kNm', wynik: stan.M / 1e6,
      opis: 'Moment w pionie, przy którym przekrój się wyczerpuje: siły w betonie i prętach razy ich odległości od środka ciężkości.',
      wzor: String.raw`M_{Rd${y}} = F_c \cdot y_c - F_s \cdot y_s`,
      podstawienie: String.raw`(${tex(Fc / 1e3)} \cdot (${tex(s.y)}) - ${tex(Fs / 1e3)} \cdot (${tex(r.y)})) \cdot 10^{-3}`,
    });
    if (zBoku) {
      slad.push({
        symbol: `M_{Rd${z}}`, punkt: '6.1', jednostka: 'kNm', wynik: stan.Mbok / 1e6,
        opis: 'Moment w bok w tym samym stanie granicznym.',
        wzor: String.raw`M_{Rd,z} = F_s \cdot z_s - F_c \cdot z_c`,
        podstawienie: String.raw`(${tex(Fs / 1e3)} \cdot (${tex(r.z)}) - ${tex(Fc / 1e3)} \cdot (${tex(s.z)})) \cdot 10^{-3}`,
      });
    }
  }
  const razem = wypadkowy(m.skutek);
  slad.push({
    symbol: 'M_{Rd}', punkt: '6.1', jednostka: 'kNm', wynik: Number.isFinite(wytezenie) && wytezenie > 0 ? razem / wytezenie : 0,
    opis: `Nośność w kierunku działającego momentu${N === 0 ? '' : ', gdy siła podłużna rośnie razem z nim'}. Odczytana z krzywej, w której policzone punkty łączą odcinki, więc bywa o ułamek procenta mniejsza niż w pojedynczym stanie powyżej.`,
    wzor: String.raw`M_{Rd} = \min_i \frac{d_i}{\vec{n}_i \cdot \vec{m}}`, podstawienie: tex(Number.isFinite(wytezenie) && wytezenie > 0 ? razem / wytezenie : 0, 2),
  }, {
    symbol: String.raw`\frac{M_{Ed}}{M_{Rd}}`, punkt: '6.1', jednostka: '', wynik: wytezenie,
    opis: zBoku ? 'Wykorzystanie nośności: wypadkowy moment względem nośności w tym samym kierunku. Wartość 1 oznacza wyczerpanie.' : 'Wykorzystanie nośności na zginanie. Wartość 1 oznacza wyczerpanie.',
    wzor: zBoku ? String.raw`\frac{\sqrt{M_{Ed,y}^2 + M_{Ed,z}^2}}{M_{Rd}} \le 1` : String.raw`\frac{M_{Ed}}{M_{Rd}} \le 1`,
    podstawienie: String.raw`\frac{${tex(razem, 2)}}{${tex(Number.isFinite(wytezenie) && wytezenie > 0 ? razem / wytezenie : 0, 2)}}`,
  });
}

import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import { niosace, zamocowana } from '../podpory.ts';
import type { Obciazenie, Parametry, Projekt } from '../schemat.ts';
import { tex } from '../sgn/wspolne.ts';
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import type { Analiza, Krok } from '../wyniki.ts';

export type KsztaltObciazenia = 'rownomierne' | readonly number[];

export interface ParaWspolczynnikow {
  readonly stale: number;
  readonly zmienne: number;
}

export interface WspolczynnikiTablic {
  readonly przesla: readonly { readonly max: ParaWspolczynnikow; readonly min: ParaWspolczynnikow }[];
  readonly podpory: readonly ParaWspolczynnikow[];
  readonly zPrawej: readonly ParaWspolczynnikow[];
  readonly zLewej: readonly ParaWspolczynnikow[];
}

const sumuj = (liczby: readonly number[]): number => liczby.reduce((s, v) => s + v, 0);

const przyPodporze = (alfa: number): number => alfa * (1 - alfa ** 2);

interface Przeslo {
  readonly obrot: { readonly lewa: number; readonly prawa: number };
  readonly V: { readonly lewa: number; readonly prawa: number };
  readonly moment: (x: number) => number;
  readonly miejsca: (dM: number) => readonly number[];
}

function przesloSwobodne(ksztalt: KsztaltObciazenia): Przeslo {
  if (ksztalt === 'rownomierne') return { obrot: { lewa: 1 / 4, prawa: 1 / 4 }, V: { lewa: 1 / 2, prawa: -1 / 2 }, moment: (x) => (x * (1 - x)) / 2, miejsca: (dM) => [Math.min(1, Math.max(0, 1 / 2 + dM))] };

  return {
    obrot: { lewa: sumuj(ksztalt.map((a) => przyPodporze(1 - a))), prawa: sumuj(ksztalt.map(przyPodporze)) }, V: { lewa: sumuj(ksztalt.map((a) => 1 - a)), prawa: -sumuj(ksztalt) },
    moment: (x) => sumuj(ksztalt.map((a) => (x <= a ? (1 - a) * x : a * (1 - x)))), miejsca: () => ksztalt,
  };
}

function momentyPodporowe({ obrot }: Przeslo, obciazone: readonly boolean[]): number[] {
  const prawe = obciazone.slice(1).map((nastepne, i) => -((obciazone[i] ? obrot.prawa : 0) + (nastepne ? obrot.lewa : 0)));
  const przekatna: number[] = [];
  const wolne: number[] = [];

  for (const [i, b] of prawe.entries()) {
    const iloraz = i === 0 ? 0 : 1 / przekatna[i - 1]!;
    przekatna.push(4 - iloraz);
    wolne.push(b - iloraz * (wolne[i - 1] ?? 0));
  }

  const M = Array.from({ length: obciazone.length + 1 }, () => 0);

  for (let i = prawe.length - 1; i >= 0; i--) M[i + 1] = (wolne[i]! - M[i + 2]!) / przekatna[i]!;

  return M;
}

export function wspolczynnikiTablic(przesel: number, ksztalt: KsztaltObciazenia): WspolczynnikiTablic {
  const swobodne = przesloSwobodne(ksztalt);
  const numery = Array.from({ length: przesel }, (_, i) => i);
  const wszedzie = numery.map(() => true);
  const coDrugie = (od: number): boolean[] => numery.map((i) => (i - od) % 2 === 0);
  const obokPodpory = (s: number): boolean[] => numery.map((i) => (i < s ? (s - 1 - i) % 2 === 0 : (i - s) % 2 === 0));

  const wPrzesle = (obciazone: readonly boolean[], j: number, x: number): number => {
    const M = momentyPodporowe(swobodne, obciazone);

    return (obciazone[j] ? swobodne.moment(x) : 0) + M[j]! * (1 - x) + M[j + 1]! * x;
  };

  const najwiekszy = (obciazone: readonly boolean[], j: number): { readonly M: number; readonly x: number } => {
    const M = momentyPodporowe(swobodne, obciazone);

    return swobodne.miejsca(M[j + 1]! - M[j]!).map((x) => ({ x, M: wPrzesle(obciazone, j, x) })).reduce((a, b) => (b.M > a.M + 1e-12 ? b : a));
  };

  const podporowy = (obciazone: readonly boolean[], s: number): number => momentyPodporowe(swobodne, obciazone)[s]!;

  const tnaca = (obciazone: readonly boolean[], j: number, strona: 'lewa' | 'prawa'): number => {
    const M = momentyPodporowe(swobodne, obciazone);

    return (obciazone[j] ? swobodne.V[strona] : 0) + M[j + 1]! - M[j]!;
  };

  return {
    przesla: numery.map((j) => {
      const g = najwiekszy(wszedzie, j);

      return { max: { stale: g.M, zmienne: najwiekszy(coDrugie(j), j).M }, min: { stale: g.M, zmienne: wPrzesle(coDrugie(j + 1), j, g.x) } };
    }),
    podpory: numery.slice(1).map((s) => ({ stale: podporowy(wszedzie, s), zmienne: podporowy(obokPodpory(s), s) })),
    zPrawej: numery.map((j) => ({ stale: tnaca(wszedzie, j, 'lewa'), zmienne: tnaca(obokPodpory(j), j, 'lewa') })),
    zLewej: numery.map((j) => ({ stale: tnaca(wszedzie, j, 'prawa'), zmienne: tnaca(obokPodpory(j + 1), j, 'prawa') })),
  };
}

export interface WierszTablic {
  readonly nazwa: string;
  readonly wielkosc: 'moment' | 'sila';
  readonly zTablic: number;
  readonly zProgramu: number;
}

export interface SilyZTablic {
  readonly wiersze: readonly WierszTablic[];
  readonly roznicaPrzesel: number;
  readonly kroki: readonly KrokZeZrodlem[];
}

interface Obciazone {
  readonly ksztalt: KsztaltObciazenia;
  readonly stale: number;
  readonly zmienne: number;
}

const NAJWIECEJ_PRZESEL = 5;

const NAJWIEKSZA_ROZNICA = 0.2;

const TOLERANCJA = 0.02;

const stale = (o: Obciazenie): boolean => TABELA_ODDZIALYWAN[o.dzialanie].grupa === 'stale';

const srednia = (liczby: readonly number[]): number => sumuj(liczby) / liczby.length;

function rownomierne(obciazenia: readonly Obciazenie[], L: number): number | null {
  let suma = 0;

  for (const o of obciazenia) {
    if (o.rodzaj === 'sila') continue;

    if (o.rodzaj !== 'liniowe' || o.x1 > 1e-6 || o.x2 < L - 1e-6 || Math.abs(o.q1 - o.q2) > 1e-9) return null;
    suma += o.q1;
  }

  return suma;
}

interface SilaWPrzesle {
  readonly przeslo: number;
  readonly alfa: number;
  readonly P: number;
  readonly stale: boolean;
}

function silyWPrzeslach(obciazenia: readonly Obciazenie[], osie: readonly number[]): SilaWPrzesle[] {
  return obciazenia.flatMap((o) => {
    if (o.rodzaj !== 'sila') return [];
    const przeslo = Math.min(osie.length - 2, Math.max(0, osie.findLastIndex((x) => x <= o.x + 1e-9)));
    const alfa = (o.x - osie[przeslo]!) / (osie[przeslo + 1]! - osie[przeslo]!);

    return alfa < TOLERANCJA || alfa > 1 - TOLERANCJA ? [] : [{ przeslo, alfa, P: o.P, stale: stale(o) }];
  });
}

function jednakoweSily(sily: readonly SilaWPrzesle[], przesel: number): Obciazone | 'bez sil' | null {
  if (sily.length === 0) return 'bez sil';
  const miejsca = (j: number): number[] => [...new Set(sily.flatMap((s) => (s.przeslo === j ? [Math.round(s.alfa / TOLERANCJA)] : [])))].toSorted((a, b) => a - b);
  const wzor = miejsca(0);
  const takieSame = Array.from({ length: przesel }, (_, j) => miejsca(j)).every((m) => m.length === wzor.length && m.every((v, i) => Math.abs(v - wzor[i]!) <= 1));

  if (!takieSame) return null;
  const ksztalt = wzor.map((_, i) => srednia(sily.flatMap((s) => (Math.abs(Math.round(s.alfa / TOLERANCJA) - wzor[i]!) <= 1 ? [s.alfa] : []))));
  const naMiejsce = (ktore: boolean): number => sumuj(sily.flatMap((s) => (s.stale === ktore ? [s.P] : []))) / (przesel * wzor.length);

  return { ksztalt, stale: naMiejsce(true), zmienne: naMiejsce(false) };
}

function zebrane(obciazenia: readonly Obciazenie[], osie: readonly number[]): Obciazone[] | null {
  const L = osie.at(-1)!;
  const g = rownomierne(obciazenia.filter(stale), L);
  const q = rownomierne(obciazenia.filter((o) => !stale(o)), L);
  const sily = jednakoweSily(silyWPrzeslach(obciazenia, osie), osie.length - 1);

  if (g === null || q === null || sily === null) return null;

  return [...(g + q > 0 ? [{ ksztalt: 'rownomierne' as const, stale: g, zmienne: q }] : []), ...(sily === 'bez sil' ? [] : [sily])];
}

interface Mnozniki {
  readonly G: number;
  readonly Q: number;
}

function mnozniki({ kombinacja, gammaGsup, gammaQ, ksi }: Parametry, zmienne: readonly Obciazenie[]): Mnozniki[] | null {
  const dzialania = [...new Set(zmienne.map((o) => o.dzialanie))];

  if (dzialania.length > 1) return null;
  const psi0 = dzialania[0] ? (TABELA_ODDZIALYWAN[dzialania[0]].psi?.psi0 ?? 1) : 1;

  return kombinacja === '6.10' ? [{ G: gammaGsup, Q: gammaQ }] : [{ G: gammaGsup, Q: gammaQ * psi0 }, { G: ksi * gammaGsup, Q: gammaQ }];
}

interface Miejsce {
  readonly nazwa: string;
  readonly symbol: string;
  readonly wielkosc: WierszTablic['wielkosc'];
  readonly l: number;
  readonly pary: readonly ParaWspolczynnikow[];
  readonly zProgramu: number;
}

const iloczyn = (a: number, razy: string): string => `${tex(a, 3)} \\cdot ${razy}`;

const suma = (skladniki: readonly string[]): string => skladniki.join(' + ').replaceAll('+ -', '- ');

const LITERY = { rownomierne: { stale: 'g', zmienne: 'q' }, skupione: { stale: 'G', zmienne: 'P' } } as const;

function krokTablic({ nazwa, symbol, wielkosc, l, pary }: Miejsce, czesci: readonly Obciazone[], { G, Q }: Mnozniki, wynik: number): Krok {
  const zapis = (wartosc: (o: Obciazone, co: 'stale' | 'zmienne') => string, dlugosc: string): string => suma(czesci.map((o, i) => {
    const skladniki = (['stale', 'zmienne'] as const).flatMap((co) => (o[co] > 0 ? [iloczyn(pary[i]![co], wartosc(o, co))] : []));
    const potega = (wielkosc === 'moment' ? 1 : 0) + (o.ksztalt === 'rownomierne' ? 1 : 0);

    return `(${suma(skladniki)})${['', ` \\cdot ${dlugosc}`, ` \\cdot ${dlugosc}^2`][potega]!}`;
  }));

  return {
    symbol, nazwa, opis: `${nazwa}. Współczynniki są z tablic dla równych przęseł, a obciążenia są obliczeniowe.`, punkt: 'tablice belek ciągłych', jednostka: wielkosc === 'moment' ? 'kNm' : 'kN', wynik,
    wzor: `${symbol} = ${zapis((o, co) => LITERY[o.ksztalt === 'rownomierne' ? 'rownomierne' : 'skupione'][co], 'l')}`, podstawienie: zapis((o, co) => tex((co === 'stale' ? G : Q) * o[co], 2), tex(l, 2)),
  };
}

export function silyZTablic({ belka, obciazenia, parametry }: Pick<Projekt, 'belka' | 'obciazenia' | 'parametry'>, { x, sgn }: Pick<Analiza, 'x' | 'sgn'>): SilyZTablic | null {
  const podpory = [...niosace(belka.podpory)].toSorted((a, b) => a.x - b.x);
  const osie = podpory.map((p) => p.x);
  const l = osie.slice(1).map((v, i) => v - osie[i]!);
  const [najkrotsze, najdluzsze] = [Math.min(...l), Math.max(...l)];
  const roznicaPrzesel = najdluzsze / najkrotsze - 1;

  if (l.length < 2 || l.length > NAJWIECEJ_PRZESEL || roznicaPrzesel > NAJWIEKSZA_ROZNICA || osie[0]! > 1e-6 || osie.at(-1)! < belka.dlugosc - 1e-6 || belka.przeguby?.length || podpory.some(zamocowana)) return null;
  const czesci = zebrane(obciazenia, osie);
  const warianty = mnozniki(parametry, obciazenia.filter((o) => !stale(o)));

  if (!czesci || czesci.length === 0 || !warianty) return null;
  const tablice = czesci.map((o) => wspolczynnikiTablic(l.length, o.ksztalt));
  const stacje = (od: number, dokad: number): number[] => Array.from(x).flatMap((v, k) => (v >= od - 1e-6 && v <= dokad + 1e-6 ? [k] : []));
  const wOsi = osie.map((v) => stacje(v, v));
  const id = (s: number): string => podpory[s]!.id;

  const miejsca: Miejsce[] = [
    ...l.map((dlugosc, j): Miejsce => ({ nazwa: `Przęsło ${j + 1}`, symbol: `M_{${j + 1}}`, wielkosc: 'moment', l: dlugosc, pary: tablice.map((t) => t.przesla[j]!.max), zProgramu: Math.max(...stacje(osie[j]!, osie[j + 1]!).map((k) => sgn.Mmax[k]!)) })),
    ...l.slice(1).map((dlugosc, i): Miejsce => ({ nazwa: `Podpora ${id(i + 1)}`, symbol: `M_{${id(i + 1)}}`, wielkosc: 'moment', l: (l[i]! + dlugosc) / 2, pary: tablice.map((t) => t.podpory[i]!), zProgramu: Math.min(...wOsi[i + 1]!.map((k) => sgn.Mmin[k]!)) })),
    ...l.flatMap((dlugosc, j): Miejsce[] => [
      { nazwa: `Podpora ${id(j)}, z prawej`, symbol: `V_{${id(j)},p}`, wielkosc: 'sila', l: dlugosc, pary: tablice.map((t) => t.zPrawej[j]!), zProgramu: sgn.Vmax[wOsi[j]!.at(-1)!]! },
      { nazwa: `Podpora ${id(j + 1)}, z lewej`, symbol: `V_{${id(j + 1)},l}`, wielkosc: 'sila', l: dlugosc, pary: tablice.map((t) => t.zLewej[j]!), zProgramu: sgn.Vmin[wOsi[j + 1]![0]!]! },
    ]),
  ];

  const policzone = miejsca.map((m) => {
    const razyL = (o: Obciazone): number => (m.wielkosc === 'moment' ? m.l : 1) * (o.ksztalt === 'rownomierne' ? m.l : 1);
    const wartosc = ({ G, Q }: Mnozniki): number => sumuj(czesci.map((o, i) => (G * m.pary[i]!.stale * o.stale + Q * m.pary[i]!.zmienne * o.zmienne) * razyL(o)));
    const najgorszy = warianty.reduce((a, b) => (Math.abs(wartosc(b)) > Math.abs(wartosc(a)) ? b : a));

    return { m, wartosc: wartosc(najgorszy), krok: krokTablic(m, czesci, najgorszy, wartosc(najgorszy)) };
  });

  return { roznicaPrzesel, wiersze: policzone.map(({ m, wartosc }) => ({ nazwa: m.nazwa, wielkosc: m.wielkosc, zTablic: wartosc, zProgramu: m.zProgramu })), kroki: wgNormy('EC2-1-1:2008', policzone.map((q) => q.krok)) };
}

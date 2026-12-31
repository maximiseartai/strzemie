import { pl } from '../zapis.ts';
import { zasieg, type ElementRysunku, type Punkt2, type Warstwa } from './dxf.ts';
import { punktyKsztaltu, type Ksztalt } from './ksztalt.ts';
import type { Pozycja, RodzajPozycji } from './spis.ts';

export const WARSTWY = [
  { nazwa: 'BETON', kolor: 7 },
  { nazwa: 'KRAWEDZIE_NIEWIDOCZNE', kolor: 8, linia: 'DASHED' },
  { nazwa: 'PODPORY', kolor: 8 },
  { nazwa: 'PRETY_DOLNE', kolor: 1 },
  { nazwa: 'PRETY_GORNE', kolor: 5 },
  { nazwa: 'PRETY_BOCZNE', kolor: 6 },
  { nazwa: 'PRETY_STARTOWE', kolor: 2 },
  { nazwa: 'STRZEMIONA', kolor: 3 },
  { nazwa: 'PRETY_POLEK', kolor: 4 },
  { nazwa: 'WYMIARY', kolor: 8 },
  { nazwa: 'OPISY', kolor: 7 },
  { nazwa: 'WYKAZ', kolor: 7 },
] as const satisfies readonly Warstwa[];

export type NazwaWarstwy = (typeof WARSTWY)[number]['nazwa'];

export const linia = (warstwa: NazwaWarstwy, a: Punkt2, b: Punkt2): ElementRysunku => ({ typ: 'linia', warstwa, a, b });

export const lamana = (warstwa: NazwaWarstwy, punkty: readonly Punkt2[], zamknieta = false): ElementRysunku => ({ typ: 'lamana', warstwa, punkty, zamknieta });

export const okrag = (warstwa: NazwaWarstwy, srodek: Punkt2, r: number): ElementRysunku => ({ typ: 'okrag', warstwa, srodek, r });

export interface UlozenieNapisu {
  readonly wyrownanie?: 'lewo' | 'srodek' | 'prawo';
  readonly kat?: number;
}

export const napis = (warstwa: NazwaWarstwy, p: Punkt2, tresc: string, wysokosc: number, { wyrownanie = 'lewo', kat = 0 }: UlozenieNapisu = {}): ElementRysunku => ({ typ: 'tekst', warstwa, p, wysokosc, tresc, wyrownanie, kat });

const SZEROKOSC_ZNAKU = 0.62;

export const szerokoscNapisu = (tresc: string, wysokosc: number): number => SZEROKOSC_ZNAKU * wysokosc * tresc.length;

const przesun = ([x, y]: Punkt2, [dx, dy]: Punkt2, ile: number): Punkt2 => [x + dx * ile, y + dy * ile];

const srodek = (a: Punkt2, b: Punkt2): Punkt2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

const STOPNI = 180 / Math.PI;

interface Kierunek {
  readonly wzdluz: Punkt2;
  readonly wLewo: Punkt2;
  readonly dlugosc: number;
  readonly kat: number;
  readonly nadNapisem: Punkt2;
}

function kierunek(a: Punkt2, b: Punkt2): Kierunek {
  const dlugosc = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const wzdluz: Punkt2 = [(b[0] - a[0]) / dlugosc, (b[1] - a[1]) / dlugosc];
  const surowy = Math.atan2(wzdluz[1], wzdluz[0]) * STOPNI;
  const kat = surowy > 90 + 1e-6 ? surowy - 180 : surowy < -90 + 1e-6 ? surowy + 180 : surowy;

  return { wzdluz, wLewo: [-wzdluz[1], wzdluz[0]], dlugosc, kat, nadNapisem: [-Math.sin(kat / STOPNI), Math.cos(kat / STOPNI)] };
}

export interface OpcjeWymiaru {
  readonly pismo: number;
  readonly odsun?: number;
  readonly tresc?: string;
}

const NAD_LINIA = 0.35;

const WYZEJ_GDY_CIASNO = 1.3;

export function wymiar(a: Punkt2, b: Punkt2, { pismo, odsun = 0, tresc = pl(Math.hypot(b[0] - a[0], b[1] - a[1])) }: OpcjeWymiaru, ciasny = false): ElementRysunku[] {
  const k = kierunek(a, b);
  const [p, q] = [przesun(a, k.wLewo, odsun), przesun(b, k.wLewo, odsun)];
  const kreska = pismo / 2;
  const pomocnicza = Math.sign(odsun) * kreska;

  return [
    linia('WYMIARY', p, q),
    ...[p, q].map(([x, y]) => linia('WYMIARY', [x - kreska, y - kreska], [x + kreska, y + kreska])),
    ...(Math.abs(odsun) > pismo ? [[a, p] as const, [b, q] as const].map(([od, dokad]) => linia('WYMIARY', przesun(od, k.wLewo, pomocnicza), przesun(dokad, k.wLewo, pomocnicza))) : []),
    napis('WYMIARY', przesun(srodek(p, q), k.nadNapisem, pismo * (NAD_LINIA + (ciasny ? WYZEJ_GDY_CIASNO : 0))), tresc, pismo, { wyrownanie: 'srodek', kat: k.kat }),
  ];
}

export function lancuch(punkty: readonly Punkt2[], opcje: Omit<OpcjeWymiaru, 'tresc'>): ElementRysunku[] {
  let poprzedniWyzej = false;

  return punkty.slice(1).flatMap((b, i) => {
    const a = punkty[i]!;
    const dlugosc = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ciasny = szerokoscNapisu(pl(dlugosc), opcje.pismo) > dlugosc && !poprzedniWyzej;
    poprzedniWyzej = ciasny;

    return wymiar(a, b, opcje, ciasny);
  });
}

const PROMIEN_NUMERU = 0.7;

export const SZEROKOSC_NUMERU = 1.9;

export const numer = (nr: number, [x, y]: Punkt2, pismo: number): ElementRysunku[] => [okrag('OPISY', [x, y], PROMIEN_NUMERU * pismo), napis('OPISY', [x, y - 0.36 * pismo], String(nr), pismo, { wyrownanie: 'srodek' })];

export const opisZNumerem = (nr: number, [x, y]: Punkt2, tresc: string, pismo: number): ElementRysunku[] => [...numer(nr, [x + PROMIEN_NUMERU * pismo, y + 0.36 * pismo], pismo), napis('OPISY', [x + SZEROKOSC_NUMERU * pismo, y], tresc, pismo)];

export const szerokoscOpisu = (tresc: string, pismo: number): number => SZEROKOSC_NUMERU * pismo + szerokoscNapisu(tresc, pismo);

export interface OpcjeKsztaltu {
  readonly pismo: number;
  readonly warstwa: NazwaWarstwy;
  readonly start?: number;
}

const jestZamkniete = ({ odcinki, haki }: Ksztalt): boolean => haki.poczatek !== null && odcinki.length === 4 && odcinki[0] === odcinki[2] && odcinki[1] === odcinki[3];

export function ksztaltZWymiarami(ksztalt: Ksztalt, [x0, y0]: Punkt2, { pismo, warstwa, start = 0 }: OpcjeKsztaltu): ElementRysunku[] {
  const surowe = punktyKsztaltu(ksztalt, start);
  const [lewy, dol] = [Math.min(...surowe.map((p) => p.x)), Math.min(...surowe.map((p) => p.y))];
  const punkty = surowe.map((p): Punkt2 => [x0 + p.x - lewy, y0 + p.y - dol]);
  const naProste = ksztalt.haki.poczatek ? 1 : 0;
  const podpisane = jestZamkniete(ksztalt) ? 2 : ksztalt.odcinki.length;

  const wymiary = ksztalt.odcinki.slice(0, podpisane).map((dlugosc, i) => {
    const [a, b] = [punkty[i + naProste]!, punkty[i + naProste + 1]!];
    const k = kierunek(a, b);
    const naZewnatrz: Punkt2 = [-k.wLewo[0], -k.wLewo[1]];
    const napisIdzieWGore = naZewnatrz[0] * k.nadNapisem[0] + naZewnatrz[1] * k.nadNapisem[1] > 0;

    return napis('WYMIARY', przesun(srodek(a, b), naZewnatrz, pismo * (napisIdzieWGore ? NAD_LINIA : 1 + NAD_LINIA)), pl(dlugosc), pismo, { wyrownanie: 'srodek', kat: k.kat });
  });

  const hak = ksztalt.haki.poczatek ?? ksztalt.haki.koniec;

  const okragle = ksztalt.srednicaOkregu === undefined ? [] : [napis('WYMIARY', srodek([Math.min(...punkty.map((p) => p[0])), y0], [Math.max(...punkty.map((p) => p[0])), y0 + ksztalt.srednicaOkregu]), `⌀${pl(ksztalt.srednicaOkregu)}`, pismo, { wyrownanie: 'srodek' })];

  return [lamana(warstwa, punkty), ...wymiary, ...okragle, ...(hak ? [napis('WYMIARY', [x0, y0 - (jestZamkniete(ksztalt) ? 3 : 2) * pismo], `haki ${pl(hak.kat)}°, ${pl(hak.prosty)}`, pismo)] : [])];
}

const NAJWIECEJ_KRAWEDZI = 6;

export function poziomyKrawedzi(wartosci: readonly number[]): number[] {
  const rozne = [...new Set(wartosci.map((v) => Math.round(v)))].toSorted((a, b) => a - b);

  return rozne.length > NAJWIECEJ_KRAWEDZI ? [rozne[0]!, rozne.at(-1)!] : rozne;
}

const WARSTWA_POZYCJI: Record<RodzajPozycji, NazwaWarstwy> = { pret: 'PRETY_DOLNE', startowy: 'PRETY_STARTOWE', strzemie: 'STRZEMIONA', spinka: 'STRZEMIONA', pretPolki: 'PRETY_POLEK' };

const OD_KSZTALTU_DO_OPISU = 2;

export function rysunekPozycji(p: Pozycja, pismo: number): ElementRysunku[] {
  const naWprost = p.ksztalt.haki.poczatek === null && p.ksztalt.odcinki.length === 1;
  const ksztalt = ksztaltZWymiarami(p.ksztalt, [0, 0], { pismo, warstwa: WARSTWA_POZYCJI[p.rodzaj], start: naWprost ? 0 : -90 });

  return [...ksztalt, ...opisZNumerem(p.nr, [0, zasieg(ksztalt).max[1] + OD_KSZTALTU_DO_OPISU * pismo], `${p.liczba}⌀${pl(p.srednica)}  L = ${p.dlugosc}`, pismo)];
}

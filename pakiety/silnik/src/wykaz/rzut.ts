import { pl } from '../zapis.ts';
import { wyciagnieta, type CzescRysunku, type RysunekZbrojenia } from './arkusz.ts';
import type { ElementRysunku, Punkt2 } from './dxf.ts';
import { lamana, lancuch, linia, napis, numer, okrag, szerokoscNapisu, SZEROKOSC_NUMERU, wymiar, type NazwaWarstwy } from './kreski.ts';
import type { SpisStali } from './spis.ts';

export interface PasmoPretow {
  readonly nr: number;
  readonly kierunek: 'x' | 'y';
  readonly od: number;
  readonly do: number;
  readonly pierwszy: number;
  readonly ostatni: number;
  readonly rozstaw: number;
  readonly liczba: number;
  readonly wspolne?: readonly [od: number, dokad: number];
}

export interface WarstwaPretow {
  readonly id: 'dol' | 'gora';
  readonly nazwa: string;
  readonly pasma: readonly PasmoPretow[];
}

export type OtworPlyty = { readonly naroza: readonly Punkt2[] } | { readonly srodek: Punkt2; readonly r: number };

export interface OpisPlyty {
  readonly nazwa: string;
  readonly materialy: string;
  readonly obrys: readonly Punkt2[];
  readonly otwory: readonly OtworPlyty[];
  readonly podpory: readonly (readonly [Punkt2, Punkt2])[];
  readonly slupy: readonly (readonly Punkt2[])[];
  readonly osie: { readonly x: readonly number[]; readonly y: readonly number[] };
  readonly warstwy: readonly WarstwaPretow[];
  readonly spis: SpisStali;
  readonly uwagi: readonly string[];
}

const TYTUL = 1.6;

const WARSTWA: Record<WarstwaPretow['id'], NazwaWarstwy> = { dol: 'PRETY_DOLNE', gora: 'PRETY_GORNE' };

const obrocony = (kierunek: PasmoPretow['kierunek'], wzdluz: number, wPoprzek: number): Punkt2 => (kierunek === 'x' ? [wzdluz, wPoprzek] : [wPoprzek, wzdluz]);

interface Pudlo {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

const pudlo = (a: Punkt2, b: Punkt2, luz: number): Pudlo => ({ x0: Math.min(a[0], b[0]) - luz, x1: Math.max(a[0], b[0]) + luz, y0: Math.min(a[1], b[1]) - luz, y1: Math.max(a[1], b[1]) + luz });

const wspolnePole = (a: Pudlo, b: Pudlo): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

interface Przeszkoda extends Pudlo {
  readonly waga: number;
}

const WAGA = { opis: 9, pret: 3, linijka: 1 } as const;

interface Ulozone {
  readonly p: PasmoPretow;
  readonly wPoprzek: number;
  readonly rozlozenie: number;
}

const nakladaSie = (a: PasmoPretow, b: PasmoPretow): boolean => a.kierunek === b.kierunek && a.od < b.do && b.od < a.do && a.pierwszy < b.ostatni + 1 && b.pierwszy < a.ostatni + 1;

function uloz(pasma: readonly PasmoPretow[]): Ulozone[] {
  return pasma.map((p) => {
    const obok = pasma.filter((q) => nakladaSie(p, q));
    const ktory = obok.indexOf(p);
    const oczko = p.liczba > 1 ? (p.ostatni - p.pierwszy) / (p.liczba - 1) : 0;
    const [od, dokad] = p.wspolne ?? [p.od, p.do];

    return { p, wPoprzek: p.pierwszy + (p.wspolne ? (p.liczba - 1) >> 1 : Math.round(((ktory + 1) / (obok.length + 1)) * (p.liczba - 1))) * oczko, rozlozenie: od + ((p.kierunek === 'x' ? 0.72 : 0.28) + 0.06 * (ktory % 3)) * (dokad - od) };
  });
}

const PROB_OPISU = 41;

const ODSUN_OPISU = 0.96;

const LUZ_OPISU = 0.5;

function opisPasma({ p, wPoprzek }: Ulozone, spis: SpisStali, zajete: Przeszkoda[], pismo: number): ElementRysunku[] {
  const o = (wzdluz: number, naBok: number): Punkt2 => obrocony(p.kierunek, wzdluz, naBok);
  const { srednica, dlugosc, zmienna } = spis.pozycje.find((q) => q.nr === p.nr)!;
  const pelny = `${p.liczba}⌀${pl(srednica)} co ${pl(p.rozstaw)}  L = ${zmienna ? `${zmienna[0]} do ${zmienna[1]}` : dlugosc}`;
  const krotki = `${p.liczba}⌀${pl(srednica)}`;
  const zNumerem = (tekst: string): number => SZEROKOSC_NUMERU * pismo + szerokoscNapisu(tekst, pismo);
  const miejsce = p.do - p.od - 1.2 * pismo;
  const tekst = [pelny, krotki].find((t) => zNumerem(t) < miejsce) ?? '';
  const strona = p.kierunek === 'x' ? 1 : -1;
  const [obok, linijka] = [wPoprzek + strona * ODSUN_OPISU * pismo, wPoprzek + strona * (ODSUN_OPISU - 0.36) * pismo];
  const luz = Math.max(0, miejsce - zNumerem(tekst));

  const proby = Array.from({ length: PROB_OPISU }, (_, i) => {
    const od = p.od + 0.6 * pismo + (luz * i) / (PROB_OPISU - 1);
    const zajmie = pudlo(o(od, obok), o(od + zNumerem(tekst), obok), LUZ_OPISU * pismo);

    return { od, zajmie, kolizja: zajete.reduce((s, q) => s + q.waga * wspolnePole(q, zajmie), 0) };
  });

  const { od, zajmie } = proby.reduce((a, b) => (b.kolizja < a.kolizja - 1 ? b : a));
  zajete.push({ ...zajmie, waga: WAGA.opis });

  return [...numer(p.nr, o(od + 0.7 * pismo, obok), pismo), ...(tekst ? [napis('OPISY', o(od + SZEROKOSC_NUMERU * pismo, linijka), tekst, pismo, { kat: p.kierunek === 'x' ? 0 : 90 })] : [])];
}

const naRysunku = (q: Ulozone, wzdluz: number, naBok: number): Punkt2 => obrocony(q.p.kierunek, wzdluz, naBok);

function pretyWarstwy({ id, pasma }: WarstwaPretow, spis: SpisStali, pismo: number): ElementRysunku[] {
  const ulozone = uloz(pasma);

  const zajete = ulozone.flatMap((q): Przeszkoda[] => [
    { ...pudlo(naRysunku(q, q.p.od, q.wPoprzek), naRysunku(q, q.p.do, q.wPoprzek), 0.1 * pismo), waga: WAGA.pret },
    { ...pudlo(naRysunku(q, q.rozlozenie, q.p.pierwszy), naRysunku(q, q.rozlozenie, q.p.ostatni), 0.1 * pismo), waga: WAGA.linijka },
  ]);

  const kreska = 0.4 * pismo;

  const kreski = ulozone.flatMap((q) => {
    const { p, wPoprzek, rozlozenie } = q;
    const linijka = [linia('WYMIARY', naRysunku(q, rozlozenie, p.pierwszy), naRysunku(q, rozlozenie, p.ostatni)), ...[p.pierwszy, p.ostatni].map((v) => linia('WYMIARY', naRysunku(q, rozlozenie - kreska, v), naRysunku(q, rozlozenie + kreska, v))), okrag('WYMIARY', naRysunku(q, rozlozenie, wPoprzek), 0.2 * pismo)];

    return [lamana(WARSTWA[id], [naRysunku(q, p.od, wPoprzek), naRysunku(q, p.do, wPoprzek)]), ...(p.liczba > 1 ? linijka : [])];
  });

  return [...kreski, ...ulozone.flatMap((q) => opisPasma(q, spis, zajete, pismo))];
}

const bezPowtorzen = (punkty: readonly number[]): number[] => [...new Set(punkty.map((v) => Math.round(v)))].toSorted((a, b) => a - b);

const NAJWIECEJ_WYMIAROW = 9;

const osieAlboBrzegi = (wartosci: readonly number[], brzegi: readonly [number, number]): readonly number[] => (wartosci.length > NAJWIECEJ_WYMIAROW ? brzegi : wartosci);

function rzut(o: OpisPlyty, w: WarstwaPretow, pismo: number): ElementRysunku[] {
  const [xs, ys] = [bezPowtorzen(o.obrys.map((p) => p[0])), bezPowtorzen(o.obrys.map((p) => p[1]))];
  const [x0, x1, y0, y1] = [xs[0]!, xs.at(-1)!, ys[0]!, ys.at(-1)!];
  const [lx, ly] = [osieAlboBrzegi(bezPowtorzen(o.osie.x), [x0, x1]), osieAlboBrzegi(bezPowtorzen(o.osie.y), [y0, y1])];

  return [
    napis('OPISY', [x0, y1 + 1.5 * pismo], w.nazwa, TYTUL * pismo),
    lamana('BETON', o.obrys, true),
    ...o.podpory.map(([a, b]) => lamana('KRAWEDZIE_NIEWIDOCZNE', [a, b])), ...o.slupy.map((s) => lamana('PODPORY', s, true)),
    ...o.otwory.flatMap((q) => ('naroza' in q ? [lamana('BETON', q.naroza, true), ...(q.naroza.length === 4 ? [linia('WYMIARY', q.naroza[0]!, q.naroza[2]!), linia('WYMIARY', q.naroza[1]!, q.naroza[3]!)] : [])] : [okrag('BETON', q.srodek, q.r)])),
    ...pretyWarstwy(w, o.spis, pismo),
    ...lancuch(lx.map((x): Punkt2 => [x, y0]), { pismo, odsun: -2.8 * pismo }), ...(lx.length > 2 ? wymiar([x0, y0], [x1, y0], { pismo, odsun: -5.3 * pismo }) : []),
    ...lancuch(ly.map((y): Punkt2 => [x0, y]), { pismo, odsun: 2.8 * pismo }), ...(ly.length > 2 ? wymiar([x0, y0], [x0, y1], { pismo, odsun: 5.3 * pismo }) : []),
  ];
}

export function rysunekPlyty(o: OpisPlyty): RysunekZbrojenia {
  return {
    nazwa: o.nazwa, materialy: o.materialy, spis: o.spis, uwagi: o.uwagi,
    narysuj: (pismo): CzescRysunku[] => [
      ...o.warstwy.filter((w) => w.pasma.length > 0).map((w): CzescRysunku => ({ id: w.id, nazwa: w.nazwa, rodzaj: 'widok', elementy: rzut(o, w, pismo.widok) })),
      ...o.spis.pozycje.filter((p) => p.ksztalt.odcinki.length > 1).map((p) => wyciagnieta(p, 'widok', pismo.widok)),
    ],
  };
}

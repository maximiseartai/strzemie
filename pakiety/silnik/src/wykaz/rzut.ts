import { pl } from '../zapis.ts';
import { wyciagnieta, type CzescRysunku, type PodzialCzesci, type RozmiarKartki, type RysunekZbrojenia } from './arkusz.ts';
import type { ElementRysunku, Punkt2 } from './dxf.ts';
import { lamana, lancuch, linia, napis, numer, okrag, szerokoscNapisu, SZEROKOSC_NUMERU, wymiar, type NazwaWarstwy } from './kreski.ts';
import { granicePodzialu, przytnij, type Okno, type Przedzial } from './okno.ts';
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

const pudlo = (a: Punkt2, b: Punkt2, luz: number): Okno => ({ x0: Math.min(a[0], b[0]) - luz, x1: Math.max(a[0], b[0]) + luz, y0: Math.min(a[1], b[1]) - luz, y1: Math.max(a[1], b[1]) + luz });

const wspolnePole = (a: Okno, b: Okno): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

interface Przeszkoda extends Okno {
  readonly waga: number;
}

const WAGA = { opis: 9, pret: 3, linijka: 1 } as const;

interface PasmoWOknie extends PasmoPretow {
  readonly sztuk: number;
  readonly urwane: readonly [poczatek: boolean, koniec: boolean];
}

interface Ulozone {
  readonly p: PasmoWOknie;
  readonly wPoprzek: number;
  readonly rozlozenie: number;
}

const wCalosci = (p: PasmoPretow): PasmoWOknie => ({ ...p, sztuk: p.liczba, urwane: [false, false] });

function pasmoWOknie(p: PasmoPretow, { x0, y0, x1, y1 }: Okno, najkrotsze: number): PasmoWOknie[] {
  const [[w0, w1], [b0, b1]] = p.kierunek === 'x' ? [[x0, x1], [y0, y1]] : [[y0, y1], [x0, x1]];
  const oczko = p.liczba > 1 ? (p.ostatni - p.pierwszy) / (p.liczba - 1) : 0;
  const numerPreta = (gdzie: number): number => (oczko > 0 ? (gdzie - p.pierwszy) / oczko : gdzie < p.pierwszy ? -1 : 1);
  const [n0, n1] = [Math.max(0, Math.ceil(numerPreta(b0) - 1e-9)), Math.min(p.liczba - 1, Math.floor(numerPreta(b1) + 1e-9))];
  const [od, dokad] = p.wspolne ?? [p.od, p.do];
  const [widoczneOd, widoczneDo] = [Math.max(od, w0), Math.min(dokad, w1)];

  if (n1 < n0 || widoczneDo - widoczneOd < najkrotsze) return [];

  return [{ ...p, od: widoczneOd, do: widoczneDo, pierwszy: p.pierwszy + n0 * oczko, ostatni: p.pierwszy + n1 * oczko, liczba: n1 - n0 + 1, ...(p.wspolne && { wspolne: [widoczneOd, widoczneDo] }), sztuk: p.liczba, urwane: [n0 > 0, n1 < p.liczba - 1] }];
}

const nakladaSie = (a: PasmoPretow, b: PasmoPretow): boolean => a.kierunek === b.kierunek && a.od < b.do && b.od < a.do && a.pierwszy < b.ostatni + 1 && b.pierwszy < a.ostatni + 1;

function uloz(pasma: readonly PasmoWOknie[]): Ulozone[] {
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
  const pelny = `${p.sztuk}⌀${pl(srednica)} co ${pl(p.rozstaw)}  L = ${zmienna ? `${zmienna[0]} do ${zmienna[1]}` : dlugosc}`;
  const krotki = `${p.sztuk}⌀${pl(srednica)}`;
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

function pretyWarstwy({ id, pasma }: WarstwaPretow, spis: SpisStali, pismo: number, okno?: Okno): ElementRysunku[] {
  const ulozone = uloz(okno ? pasma.flatMap((p) => pasmoWOknie(p, okno, Math.min(pismo, p.do - p.od))) : pasma.map(wCalosci));

  const zajete = ulozone.flatMap((q): Przeszkoda[] => [
    { ...pudlo(naRysunku(q, q.p.od, q.wPoprzek), naRysunku(q, q.p.do, q.wPoprzek), 0.1 * pismo), waga: WAGA.pret },
    { ...pudlo(naRysunku(q, q.rozlozenie, q.p.pierwszy), naRysunku(q, q.rozlozenie, q.p.ostatni), 0.1 * pismo), waga: WAGA.linijka },
  ]);

  const kreska = 0.4 * pismo;

  const kreski = ulozone.flatMap((q) => {
    const { p, wPoprzek, rozlozenie } = q;
    const linijka = [linia('WYMIARY', naRysunku(q, rozlozenie, p.pierwszy), naRysunku(q, rozlozenie, p.ostatni)), ...[p.pierwszy, p.ostatni].flatMap((v, i) => (p.urwane[i] ? [] : [linia('WYMIARY', naRysunku(q, rozlozenie - kreska, v), naRysunku(q, rozlozenie + kreska, v))])), okrag('WYMIARY', naRysunku(q, rozlozenie, wPoprzek), 0.2 * pismo)];

    return [lamana(WARSTWA[id], [naRysunku(q, p.od, wPoprzek), naRysunku(q, p.do, wPoprzek)]), ...(p.sztuk > 1 ? linijka : [])];
  });

  return [...kreski, ...ulozone.flatMap((q) => opisPasma(q, spis, zajete, pismo))];
}

const bezPowtorzen = (punkty: readonly number[]): number[] => [...new Set(punkty.map((v) => Math.round(v)))].toSorted((a, b) => a - b);

const NAJWIECEJ_WYMIAROW = 9;

const osieAlboBrzegi = (wartosci: readonly number[], brzegi: readonly [number, number]): readonly number[] => (wartosci.length > NAJWIECEJ_WYMIAROW ? brzegi : wartosci);

interface Rama {
  readonly xs: readonly number[];
  readonly ys: readonly number[];
  readonly calosc: Okno;
}

function rama(o: OpisPlyty): Rama {
  const [xs, ys] = [bezPowtorzen(o.obrys.map((p) => p[0])), bezPowtorzen(o.obrys.map((p) => p[1]))];

  return { xs, ys, calosc: { x0: xs[0]!, x1: xs.at(-1)!, y0: ys[0]!, y1: ys.at(-1)! } };
}

const beton = (o: OpisPlyty): ElementRysunku[] => [
  lamana('BETON', o.obrys, true),
  ...o.podpory.map(([a, b]) => lamana('KRAWEDZIE_NIEWIDOCZNE', [a, b])), ...o.slupy.map((s) => lamana('PODPORY', s, true)),
  ...o.otwory.flatMap((q) => ('naroza' in q ? [lamana('BETON', q.naroza, true), ...(q.naroza.length === 4 ? [linia('WYMIARY', q.naroza[0]!, q.naroza[2]!), linia('WYMIARY', q.naroza[1]!, q.naroza[3]!)] : [])] : [okrag('BETON', q.srodek, q.r)])),
];

function rzut(o: OpisPlyty, w: WarstwaPretow, pismo: number): ElementRysunku[] {
  const { calosc: { x0, x1, y0, y1 } } = rama(o);
  const [lx, ly] = [osieAlboBrzegi(bezPowtorzen(o.osie.x), [x0, x1]), osieAlboBrzegi(bezPowtorzen(o.osie.y), [y0, y1])];

  return [
    napis('OPISY', [x0, y1 + 1.5 * pismo], w.nazwa, TYTUL * pismo), ...beton(o), ...pretyWarstwy(w, o.spis, pismo),
    ...lancuch(lx.map((x): Punkt2 => [x, y0]), { pismo, odsun: -2.8 * pismo }), ...(lx.length > 2 ? wymiar([x0, y0], [x1, y0], { pismo, odsun: -5.3 * pismo }) : []),
    ...lancuch(ly.map((y): Punkt2 => [x0, y]), { pismo, odsun: 2.8 * pismo }), ...(ly.length > 2 ? wymiar([x0, y0], [x0, y1], { pismo, odsun: 5.3 * pismo }) : []),
  ];
}

const BRZEG = { lewy: 4.4, dolny: 4.4, prawy: 2, gorny: 4.2 } as const;

interface CzescPodzialu {
  readonly nr: number;
  readonly okno: Okno;
  readonly obok: { readonly lewa: number | null; readonly prawa: number | null; readonly dol: number | null; readonly gora: number | null };
}

const LUZ_PRZY_CIECIU = 150;

function omijane({ otwory, slupy, podpory }: OpisPlyty, os: 0 | 1): Przedzial[] {
  const zPunktow = (punkty: readonly Punkt2[]): Przedzial => [Math.min(...punkty.map((p) => p[os])), Math.max(...punkty.map((p) => p[os]))];
  const wPoprzekCiecia = podpory.map(zPunktow).filter(([a, b]) => b - a < 1);

  return [...otwory.map((o) => ('naroza' in o ? zPunktow(o.naroza) : ([o.srodek[os] - o.r, o.srodek[os] + o.r] as const))), ...slupy.map(zPunktow), ...wPoprzekCiecia].map(([a, b]) => [a - LUZ_PRZY_CIECIU, b + LUZ_PRZY_CIECIU]);
}

function podzialRzutu(o: OpisPlyty, pismo: number, { szerokosc, wysokosc, najwiecejCzesci }: RozmiarKartki): CzescPodzialu[] | null {
  const { calosc: { x0, x1, y0, y1 } } = rama(o);
  const [naSzerokosc, naWysokosc] = [szerokosc - (BRZEG.lewy + BRZEG.prawy) * pismo, wysokosc - (BRZEG.dolny + BRZEG.gorny) * pismo];

  if (Math.min(naSzerokosc, naWysokosc) <= (BRZEG.lewy + BRZEG.prawy) * pismo) return null;
  const [gx, gy] = [granicePodzialu([x0, x1], naSzerokosc, omijane(o, 0)), granicePodzialu([y0, y1], naWysokosc, omijane(o, 1))];
  const [kolumn, wierszy] = [gx.length - 1, gy.length - 1];

  if (kolumn * wierszy > najwiecejCzesci) return null;
  const nrCzesci = (kolumna: number, wiersz: number): number | null => (kolumna < 0 || wiersz < 0 || kolumna >= kolumn || wiersz >= wierszy ? null : (wierszy - 1 - wiersz) * kolumn + kolumna + 1);

  return Array.from({ length: kolumn * wierszy }, (_, i) => {
    const [kolumna, wiersz] = [i % kolumn, wierszy - 1 - Math.floor(i / kolumn)];

    return {
      nr: i + 1, okno: { x0: gx[kolumna]!, x1: gx[kolumna + 1]!, y0: gy[wiersz]!, y1: gy[wiersz + 1]! },
      obok: { lewa: nrCzesci(kolumna - 1, wiersz), prawa: nrCzesci(kolumna + 1, wiersz), dol: nrCzesci(kolumna, wiersz - 1), gora: nrCzesci(kolumna, wiersz + 1) },
    };
  });
}

const dalej = (nr: number): string => `dalej część ${nr}`;

function liniePodzialu({ okno: { x0, y0, x1, y1 }, obok }: CzescPodzialu, pismo: number): ElementRysunku[] {
  const [sx, sy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const pion = (x: number, nr: number, naBok: number): ElementRysunku[] => [linia('WYMIARY', [x, y0 - pismo], [x, y1 + pismo]), napis('WYMIARY', [x + naBok * pismo, sy], dalej(nr), pismo, { wyrownanie: 'srodek', kat: 90 })];
  const poziom = (y: number, nr: number, naBok: number): ElementRysunku[] => [linia('WYMIARY', [x0 - pismo, y], [x1 + pismo, y]), napis('WYMIARY', [sx, y + naBok * pismo], dalej(nr), pismo, { wyrownanie: 'srodek' })];

  return [
    ...(obok.lewa === null ? [] : pion(x0, obok.lewa, -0.4)), ...(obok.prawa === null ? [] : pion(x1, obok.prawa, 1.3)),
    ...(obok.dol === null ? [] : poziom(y0, obok.dol, -1.3)), ...(obok.gora === null ? [] : poziom(y1, obok.gora, 0.4)),
  ];
}

const osieWOknie = (osie: readonly number[], od: number, dokad: number): number[] => osie.filter((v) => v >= od - 1 && v <= dokad + 1);

function czescRzutu(o: OpisPlyty, w: WarstwaPretow, pismo: number, c: CzescPodzialu, ile: number): CzescRysunku {
  const { x0, y0, x1, y1 } = c.okno;
  const nazwa = `${w.nazwa}, część ${c.nr} z ${ile}`;
  const { calosc } = rama(o);
  const [lx, ly] = [osieAlboBrzegi(bezPowtorzen(o.osie.x), [calosc.x0, calosc.x1]), osieAlboBrzegi(bezPowtorzen(o.osie.y), [calosc.y0, calosc.y1])];

  return {
    id: `${w.id}-${c.nr}`, nazwa, rodzaj: 'widok',
    elementy: [
      napis('OPISY', [x0, y1 + 2.1 * pismo], nazwa, TYTUL * pismo), ...przytnij(beton(o), c.okno), ...pretyWarstwy(w, o.spis, pismo, c.okno), ...liniePodzialu(c, pismo),
      ...lancuch(osieWOknie(lx, x0, x1).map((x): Punkt2 => [x, y0]), { pismo, odsun: -2.8 * pismo }), ...lancuch(osieWOknie(ly, y0, y1).map((y): Punkt2 => [x0, y]), { pismo, odsun: 2.8 * pismo }),
    ],
  };
}

function planPodzialu(o: OpisPlyty, czesci: readonly CzescPodzialu[], pismo: number): CzescRysunku {
  const { calosc: { x0, x1, y0, y1 } } = rama(o);
  const ciecia = (wybor: (c: CzescPodzialu) => number): number[] => bezPowtorzen(czesci.map(wybor));

  return {
    id: 'plan-podzialu', nazwa: 'Podział rzutu', rodzaj: 'widok',
    elementy: [
      napis('OPISY', [x0, y1 + 1.5 * pismo], 'Podział rzutu', TYTUL * pismo), lamana('BETON', o.obrys, true), ...o.otwory.flatMap((q) => ('naroza' in q ? [lamana('BETON', q.naroza, true)] : [okrag('BETON', q.srodek, q.r)])),
      ...ciecia((c) => c.okno.x1).filter((x) => x < x1 - 1).map((x) => linia('WYMIARY', [x, y0], [x, y1])), ...ciecia((c) => c.okno.y1).filter((y) => y < y1 - 1).map((y) => linia('WYMIARY', [x0, y], [x1, y])),
      ...czesci.map(({ nr, okno }) => napis('OPISY', [(okno.x0 + okno.x1) / 2, (okno.y0 + okno.y1) / 2 - 0.6 * pismo], String(nr), TYTUL * pismo, { wyrownanie: 'srodek' })),
      ...wymiar([x0, y0], [x1, y0], { pismo, odsun: -1.8 * pismo }), ...wymiar([x0, y0], [x0, y1], { pismo, odsun: 1.8 * pismo }),
    ],
  };
}

function podzielRzut(o: OpisPlyty, w: WarstwaPretow, pismo: number, kartka: RozmiarKartki): PodzialCzesci | null {
  const czesci = podzialRzutu(o, pismo, kartka);

  return czesci && { czesci: czesci.map((c) => czescRzutu(o, w, pismo, c, czesci.length)), plan: (p) => planPodzialu(o, czesci, p) };
}

export const UWAGA_O_PODZIALE = 'Rzut jest podzielony na części. Ten sam numer na kilku częściach to te same pręty, a liczba sztuk jest zawsze z całej płyty.';

export function rysunekPlyty(o: OpisPlyty): RysunekZbrojenia {
  return {
    nazwa: o.nazwa, materialy: o.materialy, spis: o.spis, uwagi: o.uwagi,
    narysuj: (pismo): CzescRysunku[] => [
      ...o.warstwy.filter((w) => w.pasma.length > 0).map((w): CzescRysunku => ({ id: w.id, nazwa: w.nazwa, rodzaj: 'widok', elementy: rzut(o, w, pismo.widok), podziel: (kartka) => podzielRzut(o, w, pismo.widok, kartka) })),
      ...o.spis.pozycje.filter((p) => p.ksztalt.odcinki.length > 1).map((p) => wyciagnieta(p, 'widok', pismo.widok)),
    ],
  };
}

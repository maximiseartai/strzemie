import type { DaneSlupa } from '../slup/dane.ts';
import { geometriaSlupa, type PretSlupa } from '../slup/przekroj.ts';
import { nazwaBetonu } from '../materialy.ts';
import { pl } from '../zapis.ts';
import type { CzescRysunku, RysunekZbrojenia } from './arkusz.ts';
import { wyciagnieta } from './arkusz.ts';
import type { ElementRysunku, Punkt2 } from './dxf.ts';
import { lamana, linia, napis, numer, okrag, opisZNumerem, szerokoscNapisu, wymiar, type NazwaWarstwy } from './kreski.ts';
import { hakStrzemienia, najkrotszeRamie, prosty, ramieKotwiace, srednicaGiecia, strzemieOkragle, strzemieZamkniete, wDol10, type Ksztalt } from './ksztalt.ts';
import { DLUGOSC_HANDLOWA_MM, zakotwieniePelne } from './zaklad.ts';
import { numerSztuki, zlozSpis, type SpisStali, type Sztuka } from './spis.ts';

export interface RygielPrzySlupie {
  readonly h: number;
  readonly lewy: boolean;
  readonly prawy: boolean;
}

export interface OtoczenieSlupa {
  readonly nazwa: string;
  readonly dol: RygielPrzySlupie | null;
  readonly gora: RygielPrzySlupie | null;
  readonly wyzej: boolean;
}

export interface StrefaStrzemion {
  readonly od: number;
  readonly do: number;
  readonly rozstaw: number;
}

export interface PretWSlupie {
  readonly nr: number;
  readonly pret: PretSlupa;
  readonly od: number;
  readonly do: number;
  readonly ramie: number;
}

export interface WykazSlupa {
  readonly spis: SpisStali;
  readonly poziomy: { readonly dol: number; readonly spod: number; readonly gora: number };
  readonly prety: readonly PretWSlupie[];
  readonly strefy: readonly StrefaStrzemion[];
  readonly strzemiona: readonly number[];
  readonly nrStrzemienia: number;
  readonly spinki: readonly { readonly nr: number; readonly wzdluz: 'h' | 'b'; readonly gdzie: number }[];
  readonly zaklad: number;
}

const OD_LICA = 50;

const CIENSZE_BEZ_ZAGESZCZENIA_NA_ZAKLADZIE = 14;

interface Zageszczenie {
  readonly dol: number;
  readonly gora: number;
  readonly rozstaw: number;
  readonly gesty: number;
}

export function strefyStrzemion(od: number, dokad: number, { dol, gora, rozstaw, gesty }: Zageszczenie): StrefaStrzemion[] {
  const [a, b] = [od + OD_LICA, dokad - OD_LICA];

  if (b <= a) return [{ od: (od + dokad) / 2, do: (od + dokad) / 2, rozstaw: gesty }];
  const oczek = (ile: number): number => Math.ceil((ile - OD_LICA) / gesty - 1e-9);
  const [koniecDolu, poczatekGory] = [a + oczek(dol) * gesty, b - oczek(gora) * gesty];

  if (koniecDolu + rozstaw >= poczatekGory) return [{ od: a, do: b, rozstaw: gesty }];

  return [{ od: a, do: koniecDolu, rozstaw: gesty }, { od: koniecDolu, do: poczatekGory, rozstaw }, { od: poczatekGory, do: b, rozstaw: gesty }];
}

const miejscaWStrefie = ({ od, do: dokad, rozstaw }: StrefaStrzemion): number[] => [...Array.from({ length: Math.ceil((dokad - od) / rozstaw - 1e-9) }, (_, i) => od + i * rozstaw), dokad];

const rozne = (wartosci: readonly number[]): number[] => [...new Set(wartosci.map((v) => Math.round(v)))].toSorted((a, b) => a - b);

export function ksztaltStrzemienia({ przekroj, zbrojenie: { otulina } }: Pick<DaneSlupa, 'przekroj' | 'zbrojenie'>, srednica: number): Ksztalt {
  if (przekroj.ksztalt === 'kolo') return strzemieOkragle(przekroj.srednica - 2 * otulina, srednica);
  const [y, z] = [przekroj.h / 2 - otulina - srednica / 2, przekroj.b / 2 - otulina - srednica / 2];

  return strzemieZamkniete([{ y: -y, z }, { y: -y, z: -z }, { y, z: -z }, { y, z }], srednica);
}

function gdzieSpinki({ przekroj, zbrojenie: { strzemiona } }: DaneSlupa, prety: readonly PretSlupa[]): { wzdluz: 'h' | 'b'; gdzie: number }[] {
  if (przekroj.ksztalt === 'kolo' || !strzemiona.spinki) return [];
  const miedzy = prety.filter((p) => !p.narozny);
  const naBoku = (boki: readonly PretSlupa['bok'][], os: 'y' | 'z'): number[] => rozne(miedzy.flatMap((p) => (boki.includes(p.bok) ? [p[os]] : [])));

  return [...naBoku(['dol', 'gora'], 'z').map((gdzie) => ({ wzdluz: 'h' as const, gdzie })), ...naBoku(['przod', 'tyl'], 'y').map((gdzie) => ({ wzdluz: 'b' as const, gdzie }))];
}

const spinka = (dlugosc: number, srednica: number): Ksztalt => ({ ...prosty(wDol10(dlugosc), srednica), haki: { poczatek: hakStrzemienia(srednica), koniec: hakStrzemienia(srednica) }, srednicaGiecia: srednicaGiecia(srednica) });

export function wykazSlupa(dane: DaneSlupa, o: OtoczenieSlupa): WykazSlupa {
  const { zbrojenie: { otulina, strzemiona: s } } = dane;
  const g = geometriaSlupa(dane);
  const L = dane.l * 1000;
  const poziomy = { dol: (o.dol?.h ?? 0) / 2, spod: L - (o.gora?.h ?? 0) / 2, gora: L + (o.gora?.h ?? 0) / 2 };

  const ulozone = g.prety.map((pret) => {
    const { lbd, zaklad } = zakotwieniePelne(dane, pret.srednica);
    const dokad = o.wyzej ? poziomy.gora + zaklad : poziomy.gora - otulina;
    const ramie = o.wyzej ? 0 : o.gora ? ramieKotwiace(pret.srednica, lbd, dokad - poziomy.spod) : najkrotszeRamie(pret.srednica);
    const dlugosc = wDol10(dokad - poziomy.dol);
    const ksztalt: Ksztalt = ramie > 0 ? { ...prosty(dlugosc, pret.srednica), odcinki: [dlugosc, ramie], katy: [90] } : prosty(dlugosc, pret.srednica);
    const sztuka: Sztuka = { rodzaj: 'pret', srednica: pret.srednica, gatunek: dane.stal.gatunek, ksztalt };

    return { pret, od: poziomy.dol, do: poziomy.dol + dlugosc, ramie, sztuka, zaklad };
  });

  const zaklad = Math.max(...ulozone.map((p) => p.zaklad));
  const najgrubszy = Math.max(...ulozone.map((p) => p.pret.srednica));
  const odcinek = s.odcinekPrzyKoncach ?? Math.max(g.h, g.b);
  const naZakladzie = najgrubszy > CIENSZE_BEZ_ZAGESZCZENIA_NA_ZAKLADZIE ? zaklad : 0;
  const strefy = strefyStrzemion(poziomy.dol, poziomy.spod, { dol: Math.max(odcinek, naZakladzie), gora: odcinek, rozstaw: s.rozstaw, gesty: s.rozstawPrzyKoncach });
  const strzemiona = rozne(strefy.flatMap(miejscaWStrefie));
  const poprzeczna = (rodzaj: 'strzemie' | 'spinka', ksztalt: Ksztalt): Sztuka => ({ rodzaj, srednica: s.srednica, gatunek: dane.stalStrzemion.gatunek, ksztalt });
  const strzemie = poprzeczna('strzemie', ksztaltStrzemienia(dane, dane.zbrojenie.strzemiona.srednica));
  const spinki = gdzieSpinki(dane, g.prety).map((q) => ({ ...q, sztuka: poprzeczna('spinka', spinka((q.wzdluz === 'h' ? g.h : g.b) - 2 * otulina, s.srednica)) }));
  const spis = zlozSpis([...ulozone.map(({ sztuka }) => ({ ...sztuka, liczba: 1 })), ...[strzemie, ...spinki.map((q) => q.sztuka)].map((sztuka) => ({ ...sztuka, liczba: strzemiona.length }))]);

  return {
    spis, poziomy, strefy, strzemiona, zaklad,
    prety: ulozone.map(({ sztuka, pret, od, do: dokad, ramie }) => ({ nr: numerSztuki(spis, sztuka), pret, od, do: dokad, ramie })),
    nrStrzemienia: numerSztuki(spis, strzemie),
    spinki: spinki.map(({ sztuka, ...q }) => ({ nr: numerSztuki(spis, sztuka), ...q })),
  };
}

const TYTUL = 1.6;

const RYGIEL_NA_RYSUNKU = 5;

interface Kontekst {
  readonly dane: DaneSlupa;
  readonly o: OtoczenieSlupa;
  readonly w: WykazSlupa;
  readonly h: number;
  readonly b: number;
}

const WARSTWA_BOKU: Record<PretSlupa['bok'], NazwaWarstwy> = { dol: 'PRETY_DOLNE', gora: 'PRETY_GORNE', przod: 'PRETY_BOCZNE', tyl: 'PRETY_BOCZNE', okrag: 'PRETY_DOLNE' };

function rygielZBoku({ h }: Kontekst, { lewy, prawy }: RygielPrzySlupie, [spod, gora]: readonly [number, number], pismo: number): ElementRysunku[] {
  const strona = (jest: boolean, x: number, dokad: number): ElementRysunku[] => (jest
    ? [linia('BETON', [x, spod], [dokad, spod]), linia('BETON', [x, gora], [dokad, gora]), linia('WYMIARY', [dokad, spod - pismo / 2], [dokad, gora + pismo / 2])]
    : [linia('BETON', [x, spod], [x, gora])]);

  return [...strona(lewy, 0, -RYGIEL_NA_RYSUNKU * pismo), ...strona(prawy, h, h + RYGIEL_NA_RYSUNKU * pismo)];
}

const znakPrzekroju = (nazwa: string, y: number, h: number, pismo: number): ElementRysunku[] => [
  linia('OPISY', [-1.8 * pismo, y], [-0.6 * pismo, y]), linia('OPISY', [h + 0.6 * pismo, y], [h + 1.8 * pismo, y]),
  napis('OPISY', [-1.2 * pismo, y + 0.4 * pismo], nazwa, pismo, { wyrownanie: 'srodek' }), napis('OPISY', [h + 1.2 * pismo, y + 0.4 * pismo], nazwa, pismo, { wyrownanie: 'srodek' }),
];

function pretyZBoku({ w: { prety, zaklad, poziomy }, o, h }: Kontekst, pismo: number): ElementRysunku[] {
  const wRzutach = [...new Map(prety.map((p) => [Math.round(p.pret.y), p])).values()];
  const doSrodka = (x: number): 1 | -1 => (x < h / 2 ? 1 : -1);

  return wRzutach.flatMap(({ pret, od, do: dokad, ramie }) => {
    const x = h - pret.y;
    const zRyglem = x < h / 2 ? o.gora?.lewy : o.gora?.prawy;
    const strona = zRyglem ? -doSrodka(x) : doSrodka(x);
    const startowy = x + doSrodka(x) * pret.srednica;

    return [
      lamana('PRETY_STARTOWE', [[startowy, poziomy.dol - 4 * pismo], [startowy, poziomy.dol + zaklad]]),
      lamana(WARSTWA_BOKU[pret.bok], [[x, od], [x, dokad], ...(ramie > 0 ? [[x + strona * ramie, dokad] as const] : [])]),
    ];
  });
}

function wyciagniete({ w: { spis, prety } }: Kontekst, odX: number, pismo: number): ElementRysunku[] {
  let x = odX;

  return spis.pozycje.filter((p) => p.rodzaj === 'pret').flatMap((pozycja) => {
    const { od, do: dokad, ramie, pret } = prety.find((p) => p.nr === pozycja.nr)!;
    const srodek = (od + dokad) / 2;
    const tu = x;
    x += ramie + 5 * pismo;

    return [
      lamana(WARSTWA_BOKU[pret.bok], [[tu, od], [tu, dokad], ...(ramie > 0 ? [[tu + ramie, dokad] as const] : [])]),
      ...numer(pozycja.nr, [tu, od - 1.4 * pismo], pismo),
      napis('OPISY', [tu - 0.5 * pismo, srodek], `${pozycja.liczba}⌀${pl(pozycja.srednica)}  L = ${pozycja.dlugosc}`, pismo, { wyrownanie: 'srodek', kat: 90 }),
      napis('WYMIARY', [tu + 1.4 * pismo, srodek], pl(pozycja.ksztalt.odcinki[0]!), pismo, { wyrownanie: 'srodek', kat: 90 }),
      ...(ramie > 0 ? [napis('WYMIARY', [tu + ramie / 2, dokad + 0.4 * pismo], pl(ramie), pismo, { wyrownanie: 'srodek' })] : []),
    ];
  });
}

function opisStrefy({ od, do: dokad, rozstaw }: StrefaStrzemion, pismo: number): string {
  const [krotko, dluzej] = [`co ${pl(rozstaw)}`, `co ${pl(rozstaw)} na ${pl(dokad - od)}`];

  return szerokoscNapisu(dluzej, pismo) < dokad - od ? dluzej : krotko;
}

function widok(k: Kontekst, pismo: number): ElementRysunku[] {
  const { dane: { l, zbrojenie: { otulina } }, o, w, h } = k;
  const { poziomy: { dol, spod, gora }, strefy, strzemiona, zaklad } = w;
  const L = l * 1000;
  const wyzej = gora + zaklad + 3 * pismo;
  const zLewej = (ile: number): number => -(RYGIEL_NA_RYSUNKU + ile) * pismo;
  const zPrawej = (ile: number): number => h + (RYGIEL_NA_RYSUNKU + ile) * pismo;
  const pionowy = (x: number, od: number, dokad: number, tresc?: string): ElementRysunku[] => wymiar([x, od], [x, dokad], { pismo, ...(tresc !== undefined && { tresc }) });
  const osiowy = o.dol ?? o.gora ? pionowy(zPrawej(5), 0, L, `${pl(L)} w osiach`) : [];

  return [
    napis('OPISY', [0, (o.wyzej ? wyzej : gora) + 3 * pismo], 'Widok', TYTUL * pismo),
    lamana('BETON', [[0, dol], [h, dol], [h, spod], [0, spod]], true),
    ...(o.gora ? rygielZBoku(k, o.gora, [spod, gora], pismo) : []),
    ...(o.wyzej ? [0, h].map((x) => linia('BETON', [x, gora], [x, wyzej])) : [linia('BETON', [0, gora], [h, gora])]),
    ...(o.dol ? [...rygielZBoku(k, o.dol, [dol - o.dol.h, dol], pismo), linia('BETON', [0, dol - o.dol.h], [h, dol - o.dol.h])] : [lamana('PODPORY', [[-3 * pismo, dol], [h + 3 * pismo, dol], [h + 3 * pismo, dol - 5 * pismo], [-3 * pismo, dol - 5 * pismo]], true)]),
    ...strzemiona.map((y) => linia('STRZEMIONA', [otulina, y], [h - otulina, y])),
    ...pretyZBoku(k, pismo),
    ...strefy.flatMap((s) => pionowy(zLewej(2), s.od, s.do, opisStrefy(s, pismo))),
    ...pionowy(zLewej(5), dol, dol + zaklad, `zakład ${pl(zaklad)}`),
    ...(o.wyzej ? pionowy(zLewej(5), gora, gora + zaklad, `zakład ${pl(zaklad)}`) : []),
    ...pionowy(zPrawej(2), dol, spod), ...(gora > spod ? pionowy(zPrawej(2), spod, gora) : []), ...osiowy,
    ...znakPrzekroju('B', dol + zaklad * 0.6, h, pismo), ...znakPrzekroju('A', Math.max((dol + spod) / 2, dol + zaklad + 2 * pismo), h, pismo),
    ...wyciagniete(k, zPrawej(9), pismo),
  ];
}

function obokPreta({ bok, narozny, srednica, y, z }: PretSlupa, h: number): Punkt2 {
  const [x0, y0] = [h / 2 - y, -z];
  const dlugosc = Math.hypot(x0, y0) || 1;
  const wGlab = narozny ? [-Math.sign(x0) * Math.SQRT1_2, -Math.sign(y0) * Math.SQRT1_2] : bok === 'okrag' ? [-x0 / dlugosc, -y0 / dlugosc] : bok === 'dol' || bok === 'gora' ? [-Math.sign(x0), 0] : [0, -Math.sign(y0)];

  return [wGlab[0]! * srednica, wGlab[1]! * srednica];
}

function hakiStrzemienia(x: number, y: number, srednica: number): ElementRysunku[] {
  const [odsun, dlugosc] = [2 * srednica, hakStrzemienia(srednica).prosty * Math.SQRT1_2];

  return [linia('STRZEMIONA', [x + odsun, y], [x + odsun + dlugosc, y - dlugosc]), linia('STRZEMIONA', [x, y - odsun], [x + dlugosc, y - odsun - dlugosc])];
}

function przekrojPoziomy({ dane: { przekroj: p, zbrojenie: { otulina, strzemiona: s } }, w, h, b }: Kontekst, nazwa: 'A' | 'B', pismo: number): ElementRysunku[] {
  const os = otulina + s.srednica / 2;
  const na = ({ y, z }: Pick<PretSlupa, 'y' | 'z'>): Punkt2 => [h - y, b / 2 - z];
  const w1 = (nr: number) => w.spis.pozycje.find((q) => q.nr === nr)!;
  const podluzne = w.spis.pozycje.filter((q) => q.rodzaj === 'pret');
  const rozstawy = rozne([s.rozstawPrzyKoncach, ...(nazwa === 'A' ? [s.rozstaw] : [])]).map((v) => `co ${pl(v)}`).join(' i ');

  const opisy = [
    ...podluzne.map((q) => ({ nr: q.nr, tekst: `${q.liczba}⌀${pl(q.srednica)}` })), { nr: w.nrStrzemienia, tekst: `⌀${pl(s.srednica)} ${rozstawy}` },
    ...rozne(w.spinki.map((q) => q.nr)).map((nr) => ({ nr, tekst: `spinka ⌀${pl(s.srednica)}${w1(nr).liczba > w.strzemiona.length ? `, po ${w1(nr).liczba / w.strzemiona.length}` : ''}` })),
  ];

  return [
    napis('OPISY', [0, b + 2 * pismo], `${nazwa}-${nazwa}`, TYTUL * pismo),
    ...(p.ksztalt === 'kolo' ? [okrag('BETON', [h / 2, b / 2], h / 2), okrag('STRZEMIONA', [h / 2, b / 2], h / 2 - os)] : [
      lamana('BETON', [[0, 0], [h, 0], [h, b], [0, b]], true), lamana('STRZEMIONA', [[os, os], [h - os, os], [h - os, b - os], [os, b - os]], true), ...hakiStrzemienia(os, b - os, s.srednica),
    ]),
    ...w.spinki.map((q) => (q.wzdluz === 'h' ? linia('STRZEMIONA', [os, b / 2 - q.gdzie], [h - os, b / 2 - q.gdzie]) : linia('STRZEMIONA', [h - q.gdzie, os], [h - q.gdzie, b - os]))),
    ...w.prety.map(({ pret }) => okrag(WARSTWA_BOKU[pret.bok], na(pret), pret.srednica / 2)),
    ...(nazwa === 'B' ? w.prety.map(({ pret }) => { const [x, y] = na(pret); const [dx, dy] = obokPreta(pret, h);

      return okrag('PRETY_STARTOWE', [x + dx, y + dy], pret.srednica / 2); }) : []),
    ...wymiar([0, 0], [h, 0], { pismo, odsun: -2 * pismo, ...(p.ksztalt === 'kolo' && { tresc: `⌀${pl(h)}` }) }), ...(p.ksztalt === 'kolo' ? [] : wymiar([0, 0], [0, b], { pismo, odsun: 1.5 * pismo })),
    ...opisy.flatMap(({ nr, tekst }, i) => opisZNumerem(nr, [0, -(4.5 + 1.8 * i) * pismo], tekst, pismo)),
    ...(nazwa === 'B' ? [napis('OPISY', [0, -(4.5 + 1.8 * opisy.length) * pismo], `puste kółka: pręty z dołu, zakład ${pl(w.zaklad)}`, pismo)] : []),
  ];
}

function uwagi({ dane, o, w }: Kontekst): string[] {
  const najdluzszy = Math.max(...w.spis.pozycje.map((p) => p.dlugosc));

  return [
    `Zakład ${pl(w.zaklad)} mm wychodzi z 8.7.3, gdy wszystkie pręty łączy się w jednym miejscu i są w pełni wykorzystane. Prętów wypuszczonych z dołu nie ma w tym wykazie.`,
    ...(o.wyzej || o.gora ? [] : ['Program nie wie, jaki rygiel stoi na słupie, więc pręty kończą się krótkim zagięciem pod wierzchem słupa. Wpisz wysokość rygla, a policzy ich zakotwienie.']),
    ...(o.gora ? ['Strzemion w wysokości rygla na rysunku nie ma.'] : []),
    ...(najdluzszy > DLUGOSC_HANDLOWA_MM ? [`Pręt ma ${pl(najdluzszy)} mm, a z hurtowni przyjeżdża najwyżej ${pl(DLUGOSC_HANDLOWA_MM / 1000)} m.`] : []),
    ...(dane.przekroj.ksztalt === 'kolo' ? ['Strzemiona są okrągłe, każde osobno. Spirali program nie liczy.'] : []),
  ];
}

export function rysunekSlupa(dane: DaneSlupa, o: OtoczenieSlupa): RysunekZbrojenia {
  const w = wykazSlupa(dane, o);
  const { h, b } = geometriaSlupa(dane);
  const k: Kontekst = { dane, o, w, h, b };
  const { beton, stal, stalStrzemion, zbrojenie: { otulina } } = dane;

  return {
    nazwa: o.nazwa, spis: w.spis, uwagi: uwagi(k),
    materialy: `Beton ${nazwaBetonu(beton)}, pręty ${stal.gatunek}, strzemiona ${stalStrzemion.gatunek}, otulina ${pl(otulina)} mm`,
    narysuj: (pismo): CzescRysunku[] => [
      { id: 'widok', nazwa: 'Słup z boku', rodzaj: 'widok', elementy: widok(k, pismo.widok) },
      { id: 'A', nazwa: 'Przekrój A', rodzaj: 'przekroj', elementy: przekrojPoziomy(k, 'A', pismo.przekroj) },
      { id: 'B', nazwa: 'Przekrój B, na zakładzie', rodzaj: 'przekroj', elementy: przekrojPoziomy(k, 'B', pismo.przekroj) },
      ...w.spis.pozycje.filter((p) => p.rodzaj !== 'pret').map((p) => wyciagnieta(p, 'przekroj', pismo.przekroj)),
    ],
  };
}

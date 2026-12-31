import { nazwaBetonu } from '../materialy.ts';
import { geometriaSlupa } from '../slup/przekroj.ts';
import { drugi, type DaneStopy, type KierunekStopy, type WKierunkach } from '../stopa/dane.ts';
import { naSiatceStopy, pretyStopy } from '../stopa/przekroje.ts';
import type { SlupNaStopie, StrzemionaStartowe } from '../stopa/slup-na-stopie.ts';
import { pl } from '../zapis.ts';
import { wyciagnieta, type CzescRysunku, type RysunekZbrojenia } from './arkusz.ts';
import type { ElementRysunku, Punkt2 } from './dxf.ts';
import { lamana, lancuch, linia, napis, numer, okrag, opisZNumerem, wymiar, type NazwaWarstwy } from './kreski.ts';
import { prosty, wDol10, type Ksztalt } from './ksztalt.ts';
import { ksztaltStrzemienia } from './slup.ts';
import { zakotwienieStartowe, type ZakotwienieStartowe } from './startowe.ts';
import { numerSztuki, zlozSpis, type SpisStali, type Sztuka } from './spis.ts';

export interface PretStartowy {
  readonly nr: number;
  readonly srednica: number;
  readonly L: number;
  readonly B: number;
  readonly pion: number;
  readonly ramie: number;
}

export interface WykazStopy {
  readonly spis: SpisStali;
  readonly dolne: WKierunkach<{ readonly nr: number; readonly srednica: number; readonly dlugosc: number; readonly ramie: number; readonly rozstaw: number; readonly poziom: number; readonly miejsca: readonly number[] }>;
  readonly startowe: readonly PretStartowy[];
  readonly strzemiona: (StrzemionaStartowe & { readonly nr: number }) | null;
  readonly naSiatce: number;
  readonly zaklad: number;
}

const wysokoscMm = ({ stopa }: Pick<DaneStopy, 'stopa'>): number => stopa.stopnie.reduce((s, q) => s + q.h * 1000, 0);

function dolnePrety(dane: DaneStopy, k: KierunekStopy): WykazStopy['dolne'][KierunekStopy] & { readonly sztuka: Sztuka } {
  const { stopa: { rodzaj, stopnie: [podstawa], zbrojenie: { otulina, zagiecie = 0 } }, stal } = dane;
  const { liczba, srednica, rozstaw, a: poziom } = pretyStopy(dane)[k];
  const wzdluzLawy = rodzaj === 'lawa' && k === 'L';
  const dlugosc = wzdluzLawy ? 1000 : wDol10(podstawa![k] * 1000 - 2 * otulina);
  const ramie = wzdluzLawy ? 0 : zagiecie;
  const ksztalt: Ksztalt = ramie > 0 ? { ...prosty(dlugosc, srednica), odcinki: [ramie, dlugosc, ramie], katy: [90, 90] } : prosty(dlugosc, srednica);

  return {
    nr: 0, srednica, dlugosc, ramie, rozstaw, poziom, miejsca: Array.from({ length: liczba }, (_, i) => (i - (liczba - 1) / 2) * rozstaw),
    sztuka: { rodzaj: 'pret', srednica, gatunek: stal.gatunek, ksztalt },
  };
}

const zakotwienieWStopie = (dane: DaneStopy, { dane: { beton, stal, parametry } }: SlupNaStopie, srednica: number, naSiatce: number): ZakotwienieStartowe =>
  zakotwienieStartowe({ betonStopy: dane.beton, betonSlupa: beton, stal, parametry, srednica, naProsto: wysokoscMm(dane) - naSiatce });

export function zakotwieniePretowSlupa(dane: DaneStopy, slup: SlupNaStopie): ZakotwienieStartowe[] {
  const { naSiatce, startowe } = wykazStopy(dane, slup);

  return [...new Set(startowe.map((p) => p.srednica))].toSorted((a, b) => b - a).map((srednica) => zakotwienieWStopie(dane, slup, srednica, naSiatce));
}

function pretyStartowe(dane: DaneStopy, slup: SlupNaStopie, naSiatce: number): (Omit<PretStartowy, 'nr'> & { readonly sztuka: Sztuka; readonly zaklad: number })[] {
  const { h, prety } = geometriaSlupa(slup.dane);
  const wysokosc = wysokoscMm(dane);

  return prety.map(({ y, z, srednica }) => {
    const { zaklad, ramie } = zakotwienieWStopie(dane, slup, srednica, naSiatce);
    const pion = wDol10(wysokosc + zaklad - naSiatce);
    const [wzdluzH, wzdluzB] = [h / 2 - y, z];

    return {
      srednica, pion, ramie, zaklad, ...(slup.wzdluzL === 'h' ? { L: wzdluzH, B: wzdluzB } : { L: wzdluzB, B: wzdluzH }),
      sztuka: { rodzaj: 'startowy', srednica, gatunek: slup.dane.stal.gatunek, ksztalt: { ...prosty(pion, srednica), odcinki: [pion, ramie], katy: [90] } },
    };
  });
}

const strzemieStartowe = ({ stal }: DaneStopy, { dane }: SlupNaStopie, srednica: number): Sztuka => ({ rodzaj: 'strzemie', srednica, gatunek: stal.gatunek, ksztalt: ksztaltStrzemienia(dane, srednica) });

export function wykazStopy(dane: DaneStopy, slup: SlupNaStopie | null, strzemiona: StrzemionaStartowe | null = null): WykazStopy {
  const dolne = { L: dolnePrety(dane, 'L'), B: dolnePrety(dane, 'B') };
  const naSiatce = naSiatceStopy(dane);
  const startowe = slup ? pretyStartowe(dane, slup, naSiatce) : [];
  const strzemie = slup && strzemiona ? { ...strzemiona, sztuka: strzemieStartowe(dane, slup, strzemiona.srednica) } : null;
  const spis = zlozSpis([...[dolne.L, dolne.B].map(({ sztuka, miejsca }) => ({ ...sztuka, liczba: miejsca.length })), ...startowe.map(({ sztuka }) => ({ ...sztuka, liczba: 1 })), ...(strzemie ? [{ ...strzemie.sztuka, liczba: strzemie.liczba }] : [])]);

  const zNumerem = ({ sztuka, ...p }: typeof dolne.L): WykazStopy['dolne']['L'] => ({ ...p, nr: numerSztuki(spis, sztuka) });

  return {
    spis, naSiatce, dolne: { L: zNumerem(dolne.L), B: zNumerem(dolne.B) }, zaklad: Math.max(0, ...startowe.map((p) => p.zaklad)),
    strzemiona: strzemie && { liczba: strzemie.liczba, srednica: strzemie.srednica, rozstaw: strzemie.rozstaw, nr: numerSztuki(spis, strzemie.sztuka) },
    startowe: startowe.map(({ sztuka, srednica, L, B, pion, ramie }) => ({ nr: numerSztuki(spis, sztuka), srednica, L, B, pion, ramie })),
  };
}

const TYTUL = 1.6;

const CHUDY_BETON = 100;

interface Kontekst {
  readonly dane: DaneStopy;
  readonly w: WykazStopy;
}

const WARSTWA: WKierunkach<NazwaWarstwy> = { L: 'PRETY_DOLNE', B: 'PRETY_BOCZNE' };

interface Zakres {
  readonly od: number;
  readonly do: number;
}

interface Pietro extends Zakres {
  readonly spod: number;
  readonly gora: number;
}

function pietra({ stopa: { stopnie, przesuniecie } }: DaneStopy, k: KierunekStopy): Pietro[] {
  let spod = 0;

  return stopnie.map((s, i) => {
    const srodek = i === 0 ? 0 : przesuniecie[k] * 1000;
    const p = { od: srodek - s[k] * 500, do: srodek + s[k] * 500, spod, gora: spod + s.h * 1000 };
    spod = p.gora;

    return p;
  });
}

const bezPowtorzen = (punkty: readonly number[]): number[] => [...new Set(punkty.map((v) => Math.round(v)))].toSorted((a, b) => a - b);

function slupNad({ stopa: { slup, przesuniecie } }: DaneStopy, k: KierunekStopy): Zakres {
  const srodek = przesuniecie[k] * 1000;
  const polowa = slup.ksztalt === 'kolo' ? slup.srednica / 2 : slup[k] / 2;

  return { od: srodek - polowa, do: srodek + polowa };
}

const opisRzedu = ({ miejsca, srednica, rozstaw }: Pick<WykazStopy['dolne']['L'], 'miejsca' | 'srednica' | 'rozstaw'>): string => `${miejsca.length}⌀${pl(srednica)} co ${pl(Math.floor(rozstaw + 1e-6))}`;

function pretPodSpodem({ w }: Kontekst, k: KierunekStopy, y: number, pismo: number): ElementRysunku[] {
  const { nr, dlugosc, ramie } = w.dolne[k];
  const [a, b] = [-dlugosc / 2, dlugosc / 2];
  const doCiecia = w.spis.pozycje.find((p) => p.nr === nr)!.dlugosc;
  const ramiona = ramie > 0 ? ([[a, 'prawo', -1], [b, 'lewo', 1]] as const).map(([x, wyrownanie, strona]) => napis('WYMIARY', [x + strona * 0.4 * pismo, y + ramie / 2 - 0.36 * pismo], pl(ramie), pismo, { wyrownanie })) : [];

  return [
    lamana(WARSTWA[k], [...(ramie > 0 ? [[a, y + ramie] as const] : []), [a, y], [b, y], ...(ramie > 0 ? [[b, y + ramie] as const] : [])]),
    ...opisZNumerem(nr, [a + pismo, y + 0.6 * pismo], `${opisRzedu(w.dolne[k])}  L = ${doCiecia}`, pismo), napis('WYMIARY', [0, y - 1.35 * pismo], pl(dlugosc), pismo, { wyrownanie: 'srodek' }), ...ramiona,
  ];
}

const POD_WIERZCHEM = 50;

function strzemionaZBoku({ dane, w: { strzemiona, startowe } }: Kontekst, { od, do: dokad }: Zakres, wierzch: number, pismo: number): ElementRysunku[] {
  if (!strzemiona || startowe.length === 0) return [];
  const { liczba, srednica, rozstaw, nr } = strzemiona;
  const cofniecie = dane.slupNaStopie?.dane.zbrojenie.otulina ?? 35;
  const poziomy = Array.from({ length: liczba }, (_, i) => wierzch - POD_WIERZCHEM - i * rozstaw);

  return [
    ...poziomy.map((y) => linia('STRZEMIONA', [od + cofniecie, y], [dokad - cofniecie, y])),
    ...opisZNumerem(nr, [dokad + 2 * pismo, wierzch - POD_WIERZCHEM - 0.3 * pismo], `${liczba}⌀${pl(srednica)} co ${pl(Math.floor(rozstaw + 1e-6))}`, pismo),
  ];
}

function przekroj(kontekst: Kontekst, k: KierunekStopy, pismo: number): ElementRysunku[] {
  const { dane, w } = kontekst;
  const { wprostNaGruncie = false } = dane.stopa.zbrojenie;
  const stopnie = pietra(dane, k);
  const slup = slupNad(dane, k);
  const H = stopnie.at(-1)!.gora;
  const wierzch = H + (w.zaklad > 0 ? w.zaklad + 2 * pismo : 6 * pismo);
  const [lewy, prawy] = [stopnie[0]!.od, stopnie[0]!.do];
  const spod = wprostNaGruncie ? 0 : -CHUDY_BETON;
  const w1 = w.dolne[k];
  const poprzeczne = w.dolne[drugi(k)];
  const [a, b] = [-w1.dlugosc / 2, w1.dlugosc / 2];
  const rzutowane = [...new Map(w.startowe.map((p) => [Math.round(p[k]), p])).values()];
  const srodek = (slup.od + slup.do) / 2;
  const naPoziomie = (y: number): Punkt2[] => bezPowtorzen([lewy, prawy, ...stopnie.flatMap((s) => [s.od, s.do]), slup.od, slup.do]).map((x) => [x, y] as const);

  return [
    napis('OPISY', [lewy, wierzch + 1.5 * pismo], `Przekrój wzdłuż ${k}`, TYTUL * pismo),
    ...(wprostNaGruncie ? [] : [lamana('PODPORY', [[lewy - CHUDY_BETON, 0], [prawy + CHUDY_BETON, 0], [prawy + CHUDY_BETON, spod], [lewy - CHUDY_BETON, spod]], true)]),
    lamana('BETON', [...stopnie.flatMap((s): Punkt2[] => [[s.od, s.spod], [s.od, s.gora]]), [slup.od, H], [slup.od, wierzch], [slup.do, wierzch], [slup.do, H], ...stopnie.toReversed().flatMap((s): Punkt2[] => [[s.do, s.gora], [s.do, s.spod]])], true),
    linia('WYMIARY', [slup.od - pismo, wierzch], [slup.do + pismo, wierzch]),
    lamana(WARSTWA[k], [...(w1.ramie > 0 ? [[a, w1.poziom + w1.ramie] as const] : []), [a, w1.poziom], [b, w1.poziom], ...(w1.ramie > 0 ? [[b, w1.poziom + w1.ramie] as const] : [])]),
    ...poprzeczne.miejsca.map((x) => okrag(WARSTWA[drugi(k)], [x, poprzeczne.poziom], poprzeczne.srednica / 2)),
    ...rzutowane.map((p) => {
      const x = srodek + p[k];
      const y = w.naSiatce + p.srednica / 2;
      const strona = p[k] < 0 ? -1 : 1;

      return lamana('PRETY_STARTOWE', [[x, w.naSiatce + p.pion], [x, y], ...(k === 'L' ? [[x + strona * p.ramie, y] as const] : [])]);
    }),
    ...strzemionaZBoku(kontekst, slup, H, pismo),
    ...lancuch([0, ...stopnie.map((s) => s.gora)].map((y): Punkt2 => [lewy, y]), { pismo, odsun: 3 * pismo }), ...(stopnie.length > 1 ? wymiar([lewy, 0], [lewy, H], { pismo, odsun: 5.5 * pismo }) : []),
    ...(w.zaklad > 0 ? wymiar([slup.do, H], [slup.do, H + w.zaklad], { pismo, odsun: -2.5 * pismo, tresc: `zakład ${pl(w.zaklad)}` }) : []),
    ...lancuch(naPoziomie(spod), { pismo, odsun: -2.5 * pismo }), ...wymiar([lewy, spod], [prawy, spod], { pismo, odsun: -5 * pismo }),
    ...pretPodSpodem(kontekst, k, spod - 9 * pismo - w1.ramie, pismo),
  ];
}

const prostokat = (warstwa: NazwaWarstwy, x: Zakres, y: Zakres): ElementRysunku => lamana(warstwa, [[x.od, -y.do], [x.do, -y.do], [x.do, -y.od], [x.od, -y.od]], true);

function rzut({ dane, w }: Kontekst, pismo: number): ElementRysunku[] {
  const [L, B] = [pietra(dane, 'L'), pietra(dane, 'B')];
  const [sL, sB] = [slupNad(dane, 'L'), slupNad(dane, 'B')];
  const [x0, x1, y0, y1] = [L[0]!.od, L[0]!.do, -B[0]!.do, -B[0]!.od];
  const { L: pL, B: pB } = w.dolne;
  const { slup } = dane.stopa;
  const srodekSlupa: Punkt2 = [(sL.od + sL.do) / 2, -(sB.od + sB.do) / 2];

  return [
    napis('OPISY', [x0, y1 + 4.5 * pismo], 'Rzut', TYTUL * pismo),
    ...L.map((p, i) => prostokat('BETON', p, B[i]!)),
    ...pL.miejsca.map((y) => linia('PRETY_DOLNE', [-pL.dlugosc / 2, -y], [pL.dlugosc / 2, -y])), ...pB.miejsca.map((x) => linia('PRETY_BOCZNE', [x, -pB.dlugosc / 2], [x, pB.dlugosc / 2])),
    slup.ksztalt === 'kolo' ? okrag('BETON', srodekSlupa, slup.srednica / 2) : prostokat('BETON', sL, sB),
    ...w.startowe.map((p) => okrag('PRETY_STARTOWE', [srodekSlupa[0] + p.L, srodekSlupa[1] - p.B], p.srednica / 2)),
    ...numer(pL.nr, [x1 + 1.4 * pismo, pL.miejsca[0]!], pismo), napis('OPISY', [x1 + 1.76 * pismo, pL.miejsca[0]! + 1.2 * pismo], opisRzedu(pL), pismo, { kat: 90 }),
    ...numer(pB.nr, [pB.miejsca[0]!, y1 + 1.4 * pismo], pismo), napis('OPISY', [pB.miejsca[0]! + 1.2 * pismo, y1 + 1.04 * pismo], opisRzedu(pB), pismo),
    ...lancuch(bezPowtorzen([x0, x1, sL.od, sL.do]).map((x): Punkt2 => [x, y0]), { pismo, odsun: -2 * pismo }), ...(sL.od > x0 || sL.do < x1 ? wymiar([x0, y0], [x1, y0], { pismo, odsun: -4.5 * pismo }) : []),
    ...lancuch(bezPowtorzen([y0, y1, -sB.do, -sB.od]).map((y): Punkt2 => [x0, y]), { pismo, odsun: 2 * pismo }), ...wymiar([x0, y0], [x0, y1], { pismo, odsun: 4.5 * pismo }),
  ];
}

function uwagi({ stopa }: DaneStopy, slup: SlupNaStopie | null, w: WykazStopy): string[] {
  return [
    ...(stopa.rodzaj === 'lawa' ? ['Wykaz jest na 1 m ławy. Zakładów prętów biegnących wzdłuż ławy w nim nie ma.'] : []),
    ...(slup ? [`Pręty startowe mają zakład ${pl(w.zaklad)} mm ze słupem, 8.7.3, a w stopie są zakotwione jak pręty w pełni wykorzystane, 8.4.4.${w.strzemiona ? ' Obejmują je strzemiona, pierwsze 5 cm pod wierzchem stopy.' : ''}`]
      : [`Program nie wie, jakie pręty ma ${stopa.rodzaj === 'lawa' ? 'ściana' : 'słup'}, więc prętów startowych na rysunku nie ma.`]),
  ];
}

export function rysunekStopy(dane: DaneStopy, slup: SlupNaStopie | null, nazwa: string, strzemiona: StrzemionaStartowe | null = null): RysunekZbrojenia {
  const w = wykazStopy(dane, slup, strzemiona);
  const k: Kontekst = { dane, w };
  const { beton, stal, stopa } = dane;

  return {
    nazwa, spis: w.spis, uwagi: uwagi(dane, slup, w),
    materialy: `Beton ${nazwaBetonu(beton)}, stal ${stal.gatunek}, otulina ${pl(stopa.zbrojenie.otulina)} mm, spód ${pl(stopa.glebokosc, 2)} m pod terenem`,
    narysuj: (pismo): CzescRysunku[] => [
      ...(stopa.rodzaj === 'lawa' ? (['B'] as const) : (['L', 'B'] as const)).map((q): CzescRysunku => ({ id: `przekroj-${q}`, nazwa: `Przekrój stopy wzdłuż ${q}`, rodzaj: 'widok', elementy: przekroj(k, q, pismo.widok) })),
      { id: 'rzut', nazwa: 'Rzut stopy', rodzaj: 'widok', elementy: rzut(k, pismo.widok) },
      ...w.spis.pozycje.filter((p) => p.rodzaj === 'startowy').map((p) => wyciagnieta(p, 'widok', pismo.widok)),
    ],
  };
}

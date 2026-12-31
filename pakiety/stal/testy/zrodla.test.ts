import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KOMBINACJA_PL } from '@strzemie/silnik/wspolne';
import { policzBelke, type BelkaStalowa } from '../src/belka.ts';
import { zwichrzenieZEnergii, type SilaSkupiona } from '../src/energia.ts';
import { E_MPA, G_MPA } from '../src/gatunki.ts';
import { nosnoscScinaniaN, nosnoscZginaniaNmm, poleScinania } from '../src/nosnosc.ts';
import { zwichrzenieUproszczone } from '../src/pas-zastepczy.ts';
import { przekrojDwuteowy, type PrzekrojDwuteowy } from '../src/przekroj.ts';
import { obciazenieBelki } from '../src/obciazenie.ts';
import { wspolczynnikZwichrzenia, type KrzywaZwichrzenia } from '../src/zwichrzenie.ts';

type Liczby = Record<string, number>;

interface Zrodla {
  SX001: { profil: string; L: number; rozstaw: number; stale: number; zmienne: number; kc: number; wynik: Liczby };
  SX003: { profil: string; L: number; obliczeniowe: number; stezenia: number[]; wynik: Liczby; uproszczona: Liczby };
  SX007: { przekroj: PrzekrojDwuteowy; fy: number; L: number; wlasny: number; sila: number; kc: number; wynik: Liczby };
  JRC: { przyklady: { nazwa: string; WplY: number; fy: number; Mcr: number; krzywa: KrzywaZwichrzenia; wynik: Liczby; odchylka: number }[] };
  SN003: { momentyNaKoncach: [number, number][]; poprzeczne: { nazwa: string; obciazenie: 'rownomierne' | 'sila'; utwierdzona: boolean; C1: number; C2: number }[] };
}

const zrodla = JSON.parse(readFileSync(new URL('./dane/zrodla.json', import.meta.url), 'utf8')) as Zrodla;

const KNM = 1e6;

function porownaj(nasze: Liczby, zrodlo: Liczby, odchylka: number): void {
  expect(Object.keys(nasze).toSorted()).toEqual(Object.keys(zrodlo).toSorted());

  for (const [co, v] of Object.entries(nasze)) expect(Math.abs(v / zrodlo[co]! - 1), `${co}: ${v} wobec ${zrodlo[co]}`).toBeLessThan(odchylka);
}

const charakterystyki = ({ A, Iy, Iz, It, Iw, WelY, WplY }: PrzekrojDwuteowy) => ({ A: A / 1e2, Iy: Iy / 1e4, Iz: Iz / 1e4, It: It / 1e4, Iw: Iw / 1e6, WelY: WelY / 1e3, WplY: WplY / 1e3 });

const policz = (belka: BelkaStalowa) => {
  const policzona = policzBelke(belka);

  if (!policzona.ok) throw new Error(policzona.powod);

  return policzona.wynik;
};

it('SX001: belka stropowa od kN/m² do ugięcia, trzymana tylko na podporach', () => {
  const { profil, L, rozstaw, stale, zmienne, kc, wynik } = zrodla.SX001;
  const p = przekrojDwuteowy(profil)!;
  const { obliczenioweKNm, charakterystyczneKNm } = obciazenieBelki([{ dzialanie: 'G', kNm: stale * rozstaw }, { dzialanie: 'B', kNm: zmienne * rozstaw }], p, { ...KOMBINACJA_PL, kombinacja: '6.10' });
  const w = policz({ rozpietoscM: L, przekroj: p, gatunek: 'S235', obliczenioweKNm, charakterystyczneKNm, ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'gornyPas', metoda: 'walcowane', ugiecieGraniczne: 250 });
  const z = w.zwichrzenie!;
  const zTablicy = wspolczynnikZwichrzenia(z.lambda, z.krzywa, 'walcowane', kc);

  porownaj({
    ...charakterystyki(p), MEd: w.MEdKNm, VEd: w.VEdKN, smuklosc_pasa: w.klasa.pas.smuklosc, smuklosc_srodnika: w.klasa.srodnik.smuklosc, McRd: w.McRdKNm, Mcr: z.McrKNm, lambda: z.lambda,
    chi: z.chi, f: zTablicy.f, MbRd: zTablicy.chiMod * w.McRdKNm, Av: poleScinania(p) / 100, VplRd: w.VplRdKN,
  }, wynik, 0.0025);
  expect(w.ugiecieMm).toBeCloseTo(8.8, 1);
  expect(w.MbRdKNm).toBeCloseTo(91.5, 1);
});

it('SX003: stężenia co 2,5 m sprawiają, że o belce 15 m decyduje przekrój, a nie zwichrzenie', () => {
  const { profil, L, obliczeniowe, stezenia, wynik } = zrodla.SX003;
  const p = przekrojDwuteowy(profil)!;
  const w = policz({ rozpietoscM: L, przekroj: p, gatunek: 'S235', obliczenioweKNm: obliczeniowe, charakterystyczneKNm: obliczeniowe, ktoTrzyma: { rodzaj: 'belki', gdzieM: stezenia }, obciazenieNa: 'gornyPas', metoda: 'walcowane', ugiecieGraniczne: 250 });

  porownaj({ ...charakterystyki(p), MEd: w.MEdKNm, VEd: w.VEdKN, smuklosc_pasa: w.klasa.pas.smuklosc, smuklosc_srodnika: w.klasa.srodnik.smuklosc, McRd: w.McRdKNm }, wynik, 0.002);
  expect(w.MbRdKNm).toBeGreaterThan(w.MEdKNm);
});

it('SX003, metoda uproszczona: źródło zwalnia belkę z obliczeń z granicą 0,5, a z polską granicą 0,4 trzeba ją policzyć i też wystarcza', () => {
  const { profil, L, obliczeniowe, stezenia, uproszczona } = zrodla.SX003;
  const p = przekrojDwuteowy(profil)!;
  const belka = { rozpietoscM: L, przekroj: p, gatunek: 'S235', obliczenioweKNm: obliczeniowe, charakterystyczneKNm: obliczeniowe, ktoTrzyma: { rodzaj: 'belki', gdzieM: stezenia }, obciazenieNa: 'gornyPas', metoda: 'walcowane', ugiecieGraniczne: 250 } as const;
  const z = zwichrzenieUproszczone(belka, policz(belka))!;

  porownaj({ Ifz: z.przekroj.I / 1e4, Afz: z.przekroj.A / 100, ifz: z.przekroj.i / 10, lambda1: z.lambda1, lambdaF: z.lambdaF / z.kc, granica: (z.granica * 0.5) / 0.4 }, uproszczona, 0.003);
  expect(z.lambdaF).toBeGreaterThan(z.granica);
  expect(z.MbRdKNm).toBeLessThan(policz(belka).McRdKNm);
  expect(z.MbRdKNm).toBeGreaterThan(z.najwiekszyKNm);
});

const obciazona = (nazwa: string, L: number, obliczenioweKNm: number) => {
  const belka = { rozpietoscM: L, przekroj: przekrojDwuteowy(nazwa)!, gatunek: 'S235', obliczenioweKNm, charakterystyczneKNm: obliczenioweKNm, ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'gornyPas', metoda: 'walcowane', ugiecieGraniczne: 250 } as const;
  const w = policz(belka);

  return { dokladna: w.MbRdKNm, uproszczona: zwichrzenieUproszczone(belka, w)!.MbRdKNm, przekroju: w.McRdKNm };
};

it('metoda uproszczona jest ostrożniejsza: belka obciążona do nośności z momentu krytycznego jej nie spełnia, a krótka i gruba spełnia obie', () => {
  for (const nazwa of ['IPE 200', 'IPE 300', 'IPE 400', 'HEB 200']) {
    for (const L of [5, 6, 8, 10]) {
      const q = (8 * obciazona(nazwa, L, 1).dokladna) / L ** 2;

      expect(obciazona(nazwa, L, q).uproszczona, `${nazwa}, ${L} m`).toBeLessThan(obciazona(nazwa, L, q).dokladna);
    }
  }

  const { dokladna, uproszczona, przekroju } = obciazona('HEB 300', 2, 400);

  expect([dokladna, uproszczona]).toEqual([przekroju, przekroju]);
});

it('SX007: siła w środku, w miejscu, które coś trzyma z boku. C1 ze źródła pomija spaczenie, więc moment z energii jest od niego do 4% większy', () => {
  const { przekroj: p, fy, L, wlasny, sila, kc, wynik } = zrodla.SX007;
  const Lmm = L * 1000;
  const moment = (x: number) => (wlasny * x * (Lmm - x)) / 2 + (sila * 1000 * Math.min(x, Lmm - x)) / 2;
  const MEd = moment(Lmm / 2);

  const { mnoznik } = zwichrzenieZEnergii({
    L: Lmm, sztywnosci: { EIz: E_MPA * p.Iz, GIt: G_MPA * p.It, EIw: E_MPA * p.Iw }, moment, obciazenie: { q: () => wlasny, wysokosc: 0 }, sily: [], trzymanie: { wysokosc: p.h / 2, gdzie: [Lmm / 2] },
  }, 100, p.h / 2)!;

  const { Mcr = 0, ...reszta } = wynik;
  const McRd = nosnoscZginaniaNmm(p.WplY, fy) / KNM;
  const z = wspolczynnikZwichrzenia(Math.sqrt(McRd / Mcr), 'c', 'walcowane', kc);
  const zEnergii = (mnoznik * MEd) / KNM;

  porownaj({ MEd: MEd / KNM, McRd, lambda: z.lambda, chi: z.chi, f: z.f, MbRd: z.chiMod * McRd }, reszta, 0.002);
  expect(zEnergii).toBeGreaterThan(Mcr);
  expect(zEnergii).toBeLessThan(1.04 * Mcr);
});

it.each(zrodla.JRC.przyklady)('JRC $nazwa: od momentu krytycznego do nośności, krzywą ogólną', ({ WplY, fy, Mcr, krzywa, wynik, odchylka }) => {
  const McRd = nosnoscZginaniaNmm(WplY, fy) / KNM;
  const z = wspolczynnikZwichrzenia(Math.sqrt(McRd / Mcr), krzywa, 'ogolna', 1);

  porownaj({ lambda: z.lambda, ...(wynik['chi'] !== undefined && { chi: z.chi }), MbRd: z.chiMod * McRd }, wynik, odchylka);
});

describe('SN003: moment krytyczny z energii daje współczynniki z tablic, choć ich nie zna', () => {
  const L = 10_000;
  const [EIz, GIt] = [1.65e12, 2.27e10];
  const euler = (Math.PI ** 2 * EIz) / L ** 2;
  const staly = (Math.PI / L) * Math.sqrt(EIz * GIt);
  const mnoznik = (moment: (x: number) => number, q: number, sily: readonly SilaSkupiona[], wysokosc: number) => zwichrzenieZEnergii({ L, sztywnosci: { EIz, GIt, EIw: 0 }, moment, obciazenie: { q: () => q, wysokosc }, sily, trzymanie: null }, 1e9, 165)!.mnoznik;

  it.each(zrodla.SN003.momentyNaKoncach)('momenty na końcach, ψ = %f, C1 = %f', (psi, C1) => {
    expect(Math.abs((mnoznik((x) => KNM * (1 + ((psi - 1) * x) / L), 0, [], 0) * KNM) / staly - C1)).toBeLessThan(0.006);
  });

  it.each(zrodla.SN003.poprzeczne)('$nazwa: C1 = $C1, a C2 = $C2 przy obciążeniu 200 mm nad osią', ({ obciazenie, utwierdzona, C1, C2 }) => {
    const [q, P] = obciazenie === 'rownomierne' ? [1, 0] : [0, 1000];
    const wUtwierdzeniu = utwierdzona ? (q * L ** 2) / 12 + (P * L) / 8 : 0;
    const moment = (x: number) => (q * x * (L - x)) / 2 + (P * Math.min(x, L - x)) / 2 - wUtwierdzeniu;
    const najwiekszy = Math.max(wUtwierdzeniu, moment(L / 2));
    const krytyczny = (wysokosc: number) => mnoznik(moment, q, P > 0 ? [{ x: L / 2, P, wysokosc }] : [], wysokosc) * najwiekszy;
    const zg = 200;
    const wzgledny = krytyczny(zg) / (C1 * euler);

    expect(Math.abs(krytyczny(0) / staly / C1 - 1)).toBeLessThan(0.002);
    expect(Math.abs((GIt / euler - wzgledny ** 2) / (2 * wzgledny * zg) / C2 - 1)).toBeLessThan(0.015);
  });
});

it('nośność przy ścinaniu IPE 450 ze stali S275 jest taka jak w przykładzie 5 raportu JRC', () => {
  expect(nosnoscScinaniaN(przekrojDwuteowy('IPE 450')!, 275) / 1000 / 807.4).toBeCloseTo(1, 2);
});

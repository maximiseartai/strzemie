import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { szukajRownowagi, type Obciazenie, type Odksztalcenia, type Rozwiazanie } from '../przekroj/ukosnie.ts';
import { mnoznikPelzania, skurcz } from '../sgu/reologia.ts';
import { stalLiniowa } from '../sgu/rownowaga.ts';
import { KT, szerokoscRysy, type GeometriaRys } from '../sgu/rysy.ts';
import type { Krok } from '../wyniki.ts';

import type { DaneSlupa, MomentySlupa, ZestawSil } from './dane.ts';
import type { MomentyKierunku } from './momenty.ts';
import type { GeometriaSlupa } from './przekroj.ts';

const NMM = 1e6;

const WZGLEDNY_OBROT = 500;

const PASKOW_KOLA = 40;

const MOCNIEJ_WYGIETE = [3, 10, 30] as const;

export type ScianaSlupa = 'dol' | 'gora' | 'przod' | 'tyl' | 'okrag';

export interface SilyDlugotrwale extends Record<Plaszczyzna, number> {
  readonly N: number;
}

export interface RysaSlupa {
  readonly sily: SilyDlugotrwale;
  readonly sciana: ScianaSlupa | null;
  readonly phi: number;
  readonly x: number;
  readonly sigmaS: number;
  readonly srMax: number;
  readonly epsKrawedzi: number;
  readonly wysokosc: number;
  readonly waga: number;
  readonly w: number;
}

export interface SkrocenieSlupa {
  readonly N: number;
  readonly phi: number;
  readonly epsCs: number;
  readonly odSily: number;
  readonly odSkurczu: number;
  readonly skrocenie: number;
  readonly granica: number;
}

interface Poziom {
  readonly max: number;
  readonly min: number;
}

function skrajne({ poczatek, koniec, miedzy }: MomentySlupa): Poziom {
  const wartosci = miedzy ? [poczatek, koniec, miedzy.min, miedzy.max] : [poczatek, koniec];

  return { max: Math.max(...wartosci), min: Math.min(...wartosci) };
}

const najwiekszy = ({ max, min }: Poziom): number => Math.max(max, -min);

export const czescDlugotrwala = ({ opcje: { udzialDlugotrwaly }, parametry: { gammaGsup } }: Pick<DaneSlupa, 'opcje' | 'parametry'>): number => Math.min(udzialDlugotrwaly, 1 / gammaGsup);

export function silyDlugotrwale(dane: Pick<DaneSlupa, 'opcje' | 'parametry'>, zestaw: ZestawSil, kierunki: Record<Plaszczyzna, Pick<MomentyKierunku, 'zImperfekcja'>>): SilyDlugotrwale {
  const { prawieStale } = zestaw;

  const czesc = prawieStale ? 1 : czescDlugotrwala(dane);

  const N = prawieStale ? prawieStale.N : czesc * zestaw.N;

  const moment = (q: Plaszczyzna): number => {
    const { max, min } = prawieStale ? skrajne(prawieStale[q]) : skrajne(zestaw[q]);

    const [znak, strona] = max >= -min ? ([1, 0] as const) : ([-1, 1] as const);

    const dodane = zestaw.N > 0 ? Math.max(0, kierunki[q].zImperfekcja[strona].bezMinimum - najwiekszy(skrajne(zestaw[q]))) / zestaw.N : 0;

    return znak * (czesc * Math.max(max, -min) + (Number.isFinite(dodane) ? dodane * Math.max(0, N) : 0));
  };

  return { N, pion: moment('pion'), bok: moment('bok') };
}

interface SkrajSlupa {
  readonly sciana: ScianaSlupa;
  readonly cos: number;
  readonly sin: number;
}

const SCIANY: readonly SkrajSlupa[] = [{ sciana: 'dol', cos: -1, sin: 0 }, { sciana: 'gora', cos: 1, sin: 0 }, { sciana: 'przod', cos: 0, sin: 1 }, { sciana: 'tyl', cos: 0, sin: -1 }];

function warstwyPretow(prety: readonly { readonly od: number; readonly wzdluz: number; readonly srednica: number; readonly As: number }[], bezSasiada: number): GeometriaRys['warstwy'] {
  return [...new Set(prety.map((p) => Math.round(p.od * 1e6) / 1e6))].toSorted((a, b) => a - b).map((y) => {
    const zebrane = prety.filter((p) => p.od <= y + 1e-5);

    const wzdluz = zebrane.map((p) => p.wzdluz).toSorted((a, b) => a - b);

    const suma = (f: (p: (typeof zebrane)[number]) => number): number => zebrane.reduce((s, p) => s + f(p), 0);

    return {
      y, As: suma((p) => p.As), fi: suma((p) => p.srednica ** 2) / suma((p) => p.srednica), c: Math.min(...zebrane.map((p) => p.od - p.srednica / 2)),
      odstep: wzdluz.length === 1 ? bezSasiada : Math.max(...wzdluz.slice(1).map((v, i) => v - (wzdluz[i] ?? v))), szerokosc: (wzdluz.at(-1) ?? 0) - (wzdluz[0] ?? 0),
    };
  });
}

function pasmaBetonu({ przekroj }: Pick<DaneSlupa, 'przekroj'>, wymiar: number, szerokosc: number): GeometriaRys['przekroj']['pasma'] {
  if (przekroj.ksztalt === 'prostokat') return [{ y0: 0, y1: wymiar, b: szerokosc }];

  const [R, dy] = [wymiar / 2, wymiar / PASKOW_KOLA];

  return Array.from({ length: PASKOW_KOLA }, (_, i) => ({ y0: i * dy, y1: (i + 1) * dy, b: 2 * Math.sqrt(R ** 2 - (R - (i + 0.5) * dy) ** 2) }));
}

export function geometriaSciany(dane: Pick<DaneSlupa, 'przekroj' | 'beton' | 'stal'>, g: GeometriaSlupa, { cos, sin }: Omit<SkrajSlupa, 'sciana'>): GeometriaRys {
  const [wymiar, szerokosc] = Math.abs(cos) >= Math.abs(sin) ? [g.h, g.b] : [g.b, g.h];

  const prety = g.prety.map(({ y, z, srednica, As }) => {
    const [v, w] = [y - g.h / 2, z];

    return { od: wymiar / 2 - (cos * v + sin * w), wzdluz: cos * w - sin * v, srednica, As };
  });

  const rozciagane = prety.filter((p) => p.od < wymiar / 2 - 1e-6);

  const As = rozciagane.reduce((s, p) => s + p.As, 0);

  return {
    przekroj: { pasma: pasmaBetonu(dane, wymiar, szerokosc), h: wymiar, prety: prety.map((p) => ({ y: p.od, As: p.As })) },
    d: As > 0 ? wymiar - rozciagane.reduce((s, p) => s + p.As * p.od, 0) / As : 0,
    warstwy: warstwyPretow(prety, szerokosc), zebrowane: dane.stal.zebrowana, fctm: dane.beton.fctm, Es: dane.stal.Es, alfaE: dane.stal.Es / dane.beton.Ecm,
  };
}

type GeometriaWSkraju = (skraj: SkrajSlupa) => GeometriaRys;

function liczonaRaz(dane: DaneSlupa, g: GeometriaSlupa): GeometriaWSkraju {
  const plaskie = new Map<ScianaSlupa, GeometriaRys>();

  return (skraj) => {
    const gotowa = plaskie.get(skraj.sciana);

    if (gotowa) return gotowa;

    const geometria = geometriaSciany(dane, g, skraj);

    if (skraj.sciana !== 'okrag') plaskie.set(skraj.sciana, geometria);

    return geometria;
  };
}

interface Zarysowany {
  readonly dane: DaneSlupa;
  readonly g: GeometriaSlupa;
  readonly geometria: GeometriaWSkraju;
  readonly sily: SilyDlugotrwale;
  readonly phi: number;
}

interface DoOpisania {
  readonly sciana: ScianaSlupa;
  readonly slad: Krok[];
}

function rysaPrzyPelzaniu({ dane, g, geometria: wSkraju, sily, phi }: Zarysowany, opisz?: DoOpisania): RysaSlupa {
  const { beton, stal, przekroj } = dane;

  const bezRysy: RysaSlupa = { sily, sciana: null, phi, x: Math.max(g.h, g.b), sigmaS: 0, srMax: 0, epsKrawedzi: 0, wysokosc: Math.max(g.h, g.b), waga: 0, w: 0 };

  const E = beton.Ecm / (1 + phi);

  const o: Obciazenie = { N: -sily.N * 1e3, M: sily.pion * NMM, Mbok: sily.bok * NMM };

  const szukaj = szukajRownowagi(g.ukosny, { rodzaj: 'liniowe', E }, stalLiniowa(stal.Es), false);

  const bezRys: Odksztalcenia = { e0: o.N / (E * g.A), ky: -o.M / (E * g.I), kz: o.Mbok / (E * g.Ibok) };

  const stan = [bezRys, { e0: 0, ky: 0, kz: 0 }, { ...bezRys, e0: 0 }, ...MOCNIEJ_WYGIETE.map((razy) => ({ e0: bezRys.e0, ky: razy * bezRys.ky, kz: razy * bezRys.kz }))].reduce<Rozwiazanie | null>((znalezione, start) => znalezione ?? szukaj(o, start), null);

  if (!stan) return { ...bezRysy, w: Infinity };

  const { e0, ky, kz } = stan;

  const eps = (y: number, z: number): number => e0 + ky * y + kz * z;

  const [k, glowna] = [Math.hypot(ky, kz), Math.max(Math.abs(ky), Math.abs(kz))];

  const wPretach = Math.max(...g.ukosny.prety.map((p) => eps(p.y, p.z)));

  if (wPretach <= 0) return { ...bezRysy, sigmaS: stal.Es * wPretach };

  const { wierzcholki } = g.ukosny;

  const wNarozach = Array.from({ length: wierzcholki.length / 2 }, (_, i) => eps(wierzcholki[2 * i] ?? 0, wierzcholki[2 * i + 1] ?? 0));

  const [epsMax, epsMin] = [Math.max(...wNarozach), Math.min(...wNarozach)];

  const osiowo = Math.max(0, epsMin) / epsMax;

  const strefa = k > 0 ? epsMax / k : Infinity;

  const wszystkie: readonly SkrajSlupa[] = przekroj.ksztalt === 'kolo' ? [{ sciana: 'okrag', cos: k > 0 ? ky / k : -1, sin: k > 0 ? kz / k : 0 }] : SCIANY;

  const skraje = opisz ? wszystkie.filter((s) => s.sciana === opisz.sciana) : wszystkie;

  const naScianach = skraje.map((skraj): RysaSlupa => {
    const { sciana, cos, sin } = skraj;

    const waga = Math.max(osiowo, glowna > 0 ? Math.max(0, cos * ky + sin * kz) / (sciana === 'okrag' ? k : glowna) : 1);

    if (waga === 0) return bezRysy;

    const geometria = wSkraju(skraj);

    const { h } = geometria.przekroj;

    const odksztalcenie = (od: number): number => {
      const naGlebokosci = g.ukosny.prety.filter((p) => Math.abs(h / 2 - (cos * p.y + sin * p.z) - od) < 1e-4).map((p) => eps(p.y, p.z));

      return od > 0 && naGlebokosci.length > 0 ? Math.max(...naGlebokosci) : epsMax - k * od;
    };

    const { w, srMax } = szerokoscRysy(geometria, Math.min(strefa, h), odksztalcenie, KT.dlugotrwale, opisz?.slad, (1 + osiowo) / 2);

    return { sily, sciana, phi, x: Math.max(0, h - strefa), sigmaS: stal.Es * wPretach, srMax, epsKrawedzi: epsMax, wysokosc: h, waga, w: waga * w };
  });

  return naScianach.reduce((a, b) => (b.w > a.w ? b : a));
}

export function rysySlupa(dane: DaneSlupa, g: GeometriaSlupa, phi: number): (sily: SilyDlugotrwale) => RysaSlupa {
  const geometria = liczonaRaz(dane, g);

  return (sily) => {
    const [odRazu, poLatach] = [rysaPrzyPelzaniu({ dane, g, geometria, sily, phi: 0 }), rysaPrzyPelzaniu({ dane, g, geometria, sily, phi })];

    return odRazu.w > poLatach.w ? odRazu : poLatach;
  };
}

export function wzoryRysy(dane: DaneSlupa, g: GeometriaSlupa, { sily, phi, sciana }: RysaSlupa): Krok[] {
  const slad: Krok[] = [];

  if (sciana !== null) rysaPrzyPelzaniu({ dane, g, geometria: liczonaRaz(dane, g), sily, phi }, { sciana, slad });

  return slad;
}

export function skrocenieSlupa(dane: DaneSlupa, g: GeometriaSlupa, phiLiniowe: number, sily: readonly SilyDlugotrwale[]): SkrocenieSlupa {
  const { beton, beton28, stal, srodowisko, cement, l } = dane;

  const N = Math.max(0, ...sily.map((s) => s.N));

  const Ac = g.A - g.As;

  const phi = phiLiniowe * mnoznikPelzania((N * 1e3) / g.A / beton.fck);

  const Ec = beton.Ecm / (1 + phi);

  const { epsCs } = skurcz({ fck: beton28.fck, RH: srodowisko.wilgotnosc, h0: (2 * g.A) / g.u, cement });

  const sztywnosc = Ec * Ac + stal.Es * g.As;

  const [odSily, odSkurczu] = [(N * 1e3) / sztywnosc, (epsCs * Ec * Ac) / sztywnosc].map((e) => e * l * 1e3);

  const skrocenie = (odSily ?? 0) + (odSkurczu ?? 0);

  return { N, phi, epsCs, odSily: odSily ?? 0, odSkurczu: odSkurczu ?? 0, skrocenie, granica: (l * 1e3) / WZGLEDNY_OBROT };
}

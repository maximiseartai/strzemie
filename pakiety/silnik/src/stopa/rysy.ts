import type { Pasmo } from '../przekroj/geometria.ts';
import { krokPelzaniaZTekstu, pelzanie } from '../sgu/reologia.ts';
import { KT, szerokoscRysy, type GeometriaRys } from '../sgu/rysy.ts';
import { stosunek } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';

import { drugi, type DaneStopy, type KierunekStopy } from './dane.ts';
import type { CiezarStopy, KombinacjaStopy, StanPodstawy } from './obciazenia.ts';
import { odporNetto, podparcia, pretyStopy, type Podparcie } from './przekroje.ts';
import { momentWspornika, wsporniki } from './zginanie.ts';

export interface PrzekrojRys {
  readonly pasma: readonly Pasmo[];
  readonly h: number;
  readonly d: number;
  readonly As: number;
  readonly srodek: number;
  readonly I: number;
  readonly Mcr: number;
}

export interface ZarysowanyPrzekroj {
  readonly x: number;
  readonly I: number;
  readonly alfaE: number;
}

export interface RysaStopy {
  readonly faza: ZarysowanyPrzekroj;
  readonly phi: number;
  readonly sigmaS: number;
  readonly srMax: number;
}

export interface RysyStopy {
  readonly kierunek: KierunekStopy;
  readonly podparcie: Podparcie;
  readonly kombinacja: number;
  readonly przekroj: PrzekrojRys;
  readonly MRys: number;
  readonly M: number;
  readonly rysa: RysaStopy | null;
  readonly w: number;
  readonly wMax: number;
  readonly wytezenie: number;
}

const MM = 1e3;

const NMM = 1e6;

export const PRZYJETE_PELZANIE = { wilgotnosc: 50, wiek: 28 } as const;

const bezwladnosc = (pasma: readonly Pasmo[], os: number): number => pasma.reduce((s, { y0, y1, b }) => s + (b * ((y1 - os) ** 3 - (y0 - os) ** 3)) / 3, 0);

export function przekrojRys({ stopa, beton }: Pick<DaneStopy, 'stopa' | 'beton'>, kierunek: KierunekStopy, { stopien, h }: Podparcie): PrzekrojRys {
  let spod = 0;

  const pasma = stopa.stopnie.slice(0, stopien + 1).map((s): Pasmo => {
    const y0 = spod;

    spod += s.h * MM;

    return { y0, y1: spod, b: s[drugi(kierunek)] * MM };
  });

  const { As, a } = pretyStopy({ stopa })[kierunek];

  const pole = pasma.reduce((s, { y0, y1, b }) => s + b * (y1 - y0), 0);

  const srodek = pasma.reduce((s, { y0, y1, b }) => s + (b * (y1 ** 2 - y0 ** 2)) / 2, 0) / pole;

  const I = bezwladnosc(pasma, srodek);

  return { pasma, h, d: h - a, As, srodek, I, Mcr: (beton.fctm * I) / srodek / NMM };
}

export function zarysowanyPrzekroj({ pasma, h, d, As }: PrzekrojRys, alfaE: number): ZarysowanyPrzekroj {
  const sciskane = (os: number): Pasmo[] => pasma.flatMap(({ y0, y1, b }) => (y1 > os ? [{ y0: Math.max(y0, os), y1, b }] : []));

  const nadmiar = (os: number): number => sciskane(os).reduce((s, { y0, y1, b }) => s + (b * ((y1 - os) ** 2 - (y0 - os) ** 2)) / 2, 0) - alfaE * As * (os - (h - d));

  let [nisko, wysoko] = [h - d, h];

  for (let i = 0; i < 50; i++) {
    const srodek = (nisko + wysoko) / 2;

    if (nadmiar(srodek) > 0) nisko = srodek;
    else wysoko = srodek;
  }

  return { x: h - wysoko, I: bezwladnosc(sciskane(wysoko), wysoko) + alfaE * As * (wysoko - (h - d)) ** 2, alfaE };
}

interface Miejsce {
  readonly podparcie: Podparcie;
  readonly M: number;
  readonly kombinacja: number;
}

function najwiekszeMomenty(dane: DaneStopy, ciezar: CiezarStopy, kombinacje: readonly KombinacjaStopy[], kierunek: KierunekStopy, ktory: (k: KombinacjaStopy) => StanPodstawy): Map<string, Miejsce> {
  const [miejsca, policzone] = [new Map<string, Miejsce>(), new Set<StanPodstawy>()];

  for (const [kombinacja, k] of kombinacje.entries()) {
    const stan = ktory(k);

    if (k.sytuacja === 'wyjatkowa' || policzone.has(stan)) continue;

    policzone.add(stan);

    const netto = odporNetto(dane, ciezar, { ...k, gammaCiezaru: 1, obliczeniowe: stan });

    if (!netto) continue;

    for (const w of podparcia(dane.stopa).flatMap((p) => wsporniki(dane, kierunek, p))) {
      const [klucz, { M }] = [`${w.podparcie.stopien}/${w.strona}`, momentWspornika(netto, w)];

      if (M > (miejsca.get(klucz)?.M ?? -Infinity)) miejsca.set(klucz, { podparcie: w.podparcie, M, kombinacja });
    }
  }

  return miejsca;
}

export const pelzanieStopy = ({ beton }: Pick<DaneStopy, 'beton'>, { pasma, h }: PrzekrojRys, slad?: Krok[]): number => {
  const b = Math.max(...pasma.map((p) => p.b));

  const otoczenie = { fcm: beton.fcm, t0: PRZYJETE_PELZANIE.wiek, RH: PRZYJETE_PELZANIE.wilgotnosc, h0: (b * h) / (b + h) };

  const policzone = pelzanie(otoczenie);

  slad?.push(krokPelzaniaZTekstu(policzone, otoczenie));

  return policzone.phi;
};

function geometriaRys({ stopa, beton, stal }: DaneStopy, kierunek: KierunekStopy, { pasma, h, d, As }: PrzekrojRys): GeometriaRys {
  const { a, srednica, rozstaw, liczba } = pretyStopy({ stopa })[kierunek];

  return {
    przekroj: { pasma, h, prety: [{ y: a, As }] }, d, zebrowane: stal.zebrowana, fctm: beton.fctm, Es: stal.Es, alfaE: stal.Es / beton.Ecm,
    warstwy: [{ y: a, As, fi: srednica, c: a - srednica / 2, odstep: rozstaw, szerokosc: stopa.rodzaj === 'lawa' ? liczba * rozstaw : (liczba - 1) * rozstaw }],
  };
}

export function rysaPodStopa(dane: DaneStopy, kierunek: KierunekStopy, przekroj: PrzekrojRys, M: number, slad?: Krok[]): RysaStopy & { readonly w: number } {
  const { beton, stal } = dane;

  const { h, d } = przekroj;

  const phi = pelzanieStopy(dane, przekroj);

  const faza = zarysowanyPrzekroj(przekroj, (stal.Es * (1 + phi)) / beton.Ecm);

  const sigmaS = (faza.alfaE * M * NMM * (d - faza.x)) / faza.I;

  const os = h - faza.x;

  const { w, srMax } = szerokoscRysy(geometriaRys(dane, kierunek, przekroj), os, (y) => ((sigmaS / stal.Es) * (os - y)) / (d - faza.x), KT.dlugotrwale, slad);

  return { faza, phi, sigmaS, srMax, w };
}

export function rysyStopy(dane: DaneStopy, ciezar: CiezarStopy, kombinacje: readonly KombinacjaStopy[], kierunek: KierunekStopy): RysyStopy | null {
  const { parametry: { wMax } } = dane;

  const [rysujace, dlugotrwale] = [
    najwiekszeMomenty(dane, ciezar, kombinacje, kierunek, (k) => k.charakterystyczne),
    najwiekszeMomenty(dane, ciezar, kombinacje, kierunek, (k) => k.prawieStale),
  ];

  const wMiejscach = [...dlugotrwale].map(([klucz, { podparcie, M: moment, kombinacja }]): RysyStopy => {
    const [M, MRys, przekroj] = [Math.max(0, moment), Math.max(0, moment, rysujace.get(klucz)?.M ?? 0), przekrojRys(dane, kierunek, podparcie)];

    const wspolne = { kierunek, podparcie, kombinacja, przekroj, MRys, M, wMax };

    if (MRys <= przekroj.Mcr) return { ...wspolne, rysa: null, w: 0, wytezenie: 0 };

    const { w, ...rysa } = rysaPodStopa(dane, kierunek, przekroj, M);

    return { ...wspolne, rysa, w, wytezenie: stosunek(w, wMax) };
  });

  return wMiejscach.length === 0 ? null : wMiejscach.reduce((a, b) => (b.w > a.w || (b.w === a.w && b.MRys / b.przekroj.Mcr > a.MRys / a.przekroj.Mcr) ? b : a));
}

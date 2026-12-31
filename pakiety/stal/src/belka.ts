import type { Oparcie } from './docisk.ts';
import { zwichrzenieZEnergii, type PunktPostaci, type TrzymanieZBoku } from './energia.ts';
import { E_MPA, G_MPA, GAMMA_M1, granicaPlastycznosci, type GatunekStali } from './gatunki.ts';
import { klasaPrzyZginaniu, type Klasa, type KlasaPrzekroju } from './klasa.ts';
import { nosnoscScinaniaN, nosnoscZeScinaniemNmm, nosnoscZginaniaNmm, smukloscSrodnikaPrzyScinaniu, wskaznikKlasy, type SmukloscSrodnika } from './nosnosc.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';
import { krzywaZwichrzenia, rownowaznyMoment, wspolczynnikZwichrzenia, type MetodaZwichrzenia, type WspolczynnikZwichrzenia } from './zwichrzenie.ts';

export type KtoTrzymaPas = { rodzaj: 'nikt' } | { rodzaj: 'belki'; gdzieM: readonly number[] } | { rodzaj: 'plyta' };

export interface BelkaStalowa {
  rozpietoscM: number;
  przekroj: PrzekrojDwuteowy;
  gatunek: GatunekStali;
  obliczenioweKNm: number;
  charakterystyczneKNm: number;
  ktoTrzyma: KtoTrzymaPas;
  obciazenieNa: 'gornyPas' | 'os';
  metoda: MetodaZwichrzenia;
  ugiecieGraniczne: number;
  oparcie?: Oparcie;
  strop?: StropNaBelce;
}

export interface StropNaBelce {
  prawieStaleKNm: number;
  publiczny: boolean;
}

export interface WynikZwichrzenia extends WspolczynnikZwichrzenia {
  metoda: MetodaZwichrzenia;
  mnoznik: number;
  McrKNm: number;
  postac: PunktPostaci[];
  odcinekM: readonly [number, number];
  Cm: number;
}

export interface WynikBelki {
  fy: number;
  klasa: KlasaPrzekroju & { klasa: Exclude<Klasa, 4> };
  W: number;
  MEdKNm: number;
  VEdKN: number;
  McRdKNm: number;
  VplRdKN: number;
  srodnik: SmukloscSrodnika;
  zeScinaniem: { xM: number; MEdKNm: number; VEdKN: number; MVRdKNm: number } | null;
  zwichrzenie: WynikZwichrzenia | null;
  MbRdKNm: number;
  ugiecieMm: number;
  ugiecieGraniczneMm: number;
}

export type Policzona = { ok: true; wynik: WynikBelki } | { ok: false; powod: string };

const MM = 1000;

const KNM = 1e6;

const KN = 1000;

const PRZEKROJOW_NA_POLOWIE = 200;

const BEZ_ZWICHRZENIA_OD_MCR = 25;

const jestNosnaKlasa = (k: KlasaPrzekroju): k is KlasaPrzekroju & { klasa: Exclude<Klasa, 4> } => k.klasa !== 4;

const momentKNm = (q: number, L: number, x: number): number => (q * x * (L - x)) / 2;

const scinanieKN = (q: number, L: number, x: number): number => Math.abs(q * (L / 2 - x));

export function trzymanieZBoku(kto: KtoTrzymaPas, { h }: Pick<PrzekrojDwuteowy, 'h'>): TrzymanieZBoku | null {
  switch (kto.rodzaj) {
    case 'nikt': return null;
    case 'belki': return { wysokosc: h / 2, gdzie: kto.gdzieM.map((x) => x * MM) };
    case 'plyta': return { wysokosc: h / 2, gdzie: 'wszedzie' };
    default: return kto satisfies never;
  }
}

function najgorszyZeScinaniem({ rozpietoscM: L, obliczenioweKNm: q, przekroj }: BelkaStalowa, W: number, fy: number): WynikBelki['zeScinaniem'] {
  const polowaNosnosciKN = (0.5 * nosnoscScinaniaN(przekroj, fy)) / KN;
  const [naPodporze, dokadM] = [scinanieKN(q, L, 0), L / 2 - polowaNosnosciKN / q];

  if (naPodporze <= polowaNosnosciKN) return null;

  return Array.from({ length: PRZEKROJOW_NA_POLOWIE + 1 }, (_, i) => {
    const xM = dokadM * (i / PRZEKROJOW_NA_POLOWIE);
    const [MEdKNm, VEdKN] = [momentKNm(q, L, xM), scinanieKN(q, L, xM)];

    return { xM, MEdKNm, VEdKN, MVRdKNm: nosnoscZeScinaniemNmm(przekroj, W, fy, VEdKN * KN) / KNM };
  }).reduce((a, b) => (b.MEdKNm / b.MVRdKNm > a.MEdKNm / a.MVRdKNm ? b : a));
}

export interface OdcinekBelki {
  odcinekM: readonly [number, number];
  Cm: number;
  najwiekszyKNm: number;
}

export function odcinkiMiedzyStezeniami({ rozpietoscM: L, obliczenioweKNm: q, ktoTrzyma }: BelkaStalowa): OdcinekBelki[] {
  const punkty = ktoTrzyma.rodzaj === 'belki' ? ktoTrzyma.gdzieM.filter((x) => x > 0 && x < L).toSorted((a, b) => a - b) : [];
  const granice = [0, ...punkty, L];

  return granice.slice(1).map((b, i) => {
    const a = granice[i]!;
    const [Ma, Mb, Ms] = [a, b, (a + b) / 2].map((x) => momentKNm(q, L, x)) as [number, number, number];

    return { odcinekM: [a, b] as const, Cm: rownowaznyMoment([Ma, Mb], Ms), najwiekszyKNm: Math.max(Ma, Mb, a < L / 2 && L / 2 < b ? momentKNm(q, L, L / 2) : 0) };
  });
}

function najostrzejszyOdcinek(belka: BelkaStalowa): OdcinekBelki {
  const odcinki = odcinkiMiedzyStezeniami(belka);
  const szczyt = Math.max(...odcinki.map((o) => o.najwiekszyKNm));

  return odcinki.filter((o) => o.najwiekszyKNm >= szczyt * (1 - 1e-9)).reduce((a, b) => (b.Cm > a.Cm ? b : a));
}

function policzZwichrzenie(belka: BelkaStalowa, W: number, fy: number, MEdKNm: number): WynikZwichrzenia | null {
  const { rozpietoscM, przekroj, obliczenioweKNm: q, ktoTrzyma, obciazenieNa, metoda } = belka;
  const L = rozpietoscM * MM;

  const zEnergii = zwichrzenieZEnergii({
    L, sztywnosci: { EIz: E_MPA * przekroj.Iz, GIt: G_MPA * przekroj.It, EIw: E_MPA * przekroj.Iw },
    moment: (x) => (q * x * (L - x)) / 2, obciazenie: { q: () => q, wysokosc: obciazenieNa === 'gornyPas' ? przekroj.h / 2 : 0 }, sily: [], trzymanie: trzymanieZBoku(ktoTrzyma, przekroj),
  }, (BEZ_ZWICHRZENIA_OD_MCR * W * fy) / (MEdKNm * KNM), przekroj.h / 2);

  if (!zEnergii) return null;
  const { mnoznik, postac } = zEnergii;
  const McrKNm = mnoznik * MEdKNm;
  const { odcinekM, Cm } = najostrzejszyOdcinek(belka);
  const krzywa = krzywaZwichrzenia(przekroj, metoda);

  return { ...wspolczynnikZwichrzenia(Math.sqrt((W * fy) / (McrKNm * KNM)), krzywa, metoda, Math.sqrt(Cm)), metoda, mnoznik, McrKNm, postac, odcinekM, Cm };
}

export function policzBelke(belka: BelkaStalowa): Policzona {
  const { rozpietoscM: L, przekroj, gatunek, obliczenioweKNm: q, charakterystyczneKNm, ugiecieGraniczne } = belka;
  const fy = granicaPlastycznosci(gatunek, Math.max(przekroj.tf, przekroj.tw));
  const klasa = klasaPrzyZginaniu(przekroj, fy);

  if (!jestNosnaKlasa(klasa)) return { ok: false, powod: `${przekroj.nazwa} ze stali ${gatunek} ma ścianki tak smukłe, że wybrzuszą się przed osiągnięciem granicy plastyczności (klasa 4). Takich przekrojów program jeszcze nie liczy.` };
  const W = wskaznikKlasy(przekroj, klasa.klasa);
  const MEdKNm = momentKNm(q, L, L / 2);
  const zwichrzenie = policzZwichrzenie(belka, W, fy, MEdKNm);

  return {
    ok: true, wynik: {
      fy, klasa, W, MEdKNm, VEdKN: scinanieKN(q, L, 0), McRdKNm: nosnoscZginaniaNmm(W, fy) / KNM, VplRdKN: nosnoscScinaniaN(przekroj, fy) / KN,
      srodnik: smukloscSrodnikaPrzyScinaniu(przekroj, klasa.epsilon), zeScinaniem: najgorszyZeScinaniem(belka, W, fy), zwichrzenie,
      MbRdKNm: ((zwichrzenie?.chiMod ?? 1) * W * fy) / GAMMA_M1 / KNM,
      ugiecieMm: (5 * charakterystyczneKNm * (L * MM) ** 4) / (384 * E_MPA * przekroj.Iy), ugiecieGraniczneMm: (L * MM) / ugiecieGraniczne,
    },
  };
}

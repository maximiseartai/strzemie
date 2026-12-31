import { globSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { PARAMETRY_LICZONE, PARAMETRY_POMINIETE, PUNKTY_ZALACZNIKA, wZalaczniku, type LiczoneW, type ParametrKrajowy, type ParametrLiczony } from '../src/dane/parametry-krajowe.ts';
import {
  analizuj, betonKlasy, betonWWieku, betonZBadan, GAMMA_C_Z_BADAN, minOdstepPretow, nowaPlyta, OPCJE_SLUPA, otulinaBelki, otulinaPlyty, PARAMETRY_PL, prosty, sladObliczen, smukloscPodstawowa, STALE, wspolczynnikiMaterialow,
  type KlasaBetonu, type KlasaEkspozycji, type Projekt, type Sprawdzenie,
} from '../src/index.ts';
import { analizujPlyte } from '../src/plyta/analizuj.ts';
import { cotKratownicy, nosnoscScinania, polaczeniePolki } from '../src/sgn/scinanie.ts';
import { mimosrodySciskania, smukloscW } from '../src/sgn/sciskanie.ts';
import { sztywnoscBoczna } from '../src/sgn/statecznosc.ts';
import { rozstawRys, W_MAX_PL } from '../src/sgu/rysy.ts';
import { geometriaSlupa, materialySlupa } from '../src/slup/przekroj.ts';
import { policzSlup } from '../src/slup/index.ts';
import { scinanieSlupa } from '../src/slup/scinanie.ts';
import { przebicie as policzPrzebicie } from '../src/przebicie/index.ts';
import { policzStope } from '../src/stopa/index.ts';
import type { PunktRzutu } from '../src/stopa/pole.ts';
import { materialyStopy } from '../src/stopa/przekroje.ts';
import { NACISK_GRUNTU_BEZ_STRZEMION_MPA } from '../src/stopa/slup-na-stopie.ts';
import { rozstawPretow } from '../src/stopa/zginanie.ts';

import { porownajPomiary, zDwochKlas, type Pomiar } from './parametry-krajowe-pomoc.ts';
import { belkaNaPodporach, liniowe, policz, sila, swobodna, wspornik } from './pomoc.ts';
import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';
import { sily, stopa, zestaw as zestawStopy } from './stopa-pomoc.ts';

const SRODOWISKA = ['X0', 'XC1', 'XC2', 'XC3', 'XC4', 'XD1', 'XD2', 'XD3', 'XS1', 'XS2', 'XS3'] as const satisfies readonly KlasaEkspozycji[];

const [B, H, L] = [300, 500, 6];

const F_CK = 30;

const F_YK = 500;

const BETON = betonKlasy('C30/37');

const { gammaC: GAMMA_C, gammaS: GAMMA_S } = PARAMETRY_PL;

const F_CD = F_CK / GAMMA_C;

const F_YD = F_YK / GAMMA_S;

const F_CTD = BETON.fctk005 / GAMMA_C;

const NI = 0.6 * (1 - F_CK / 250);

const istnieje = <T>(wartosc: T | null | undefined, opis: string): T => {
  if (wartosc === null || wartosc === undefined) {
    throw new Error(`Brakuje: ${opis}.`);
  }

  return wartosc;
};

const BEZ_DANYCH_ABC = 0.7 * 1.1 * 0.7;

const jedyny = <T>(lista: readonly T[], opis: string): T => istnieje(lista[0], opis);

const granica = (sprawdzenia: readonly Sprawdzenie[], id: string): number => jedyny(sprawdzenia.filter((s) => s.id === id), id).granica;

const belka = (zmien?: (p: Projekt) => void, q = 20): Projekt => swobodna(L, [liniowe('g', 'G', q, 0, L)], zmien);

const warunekBelki = (id: string, projekt = belka()): number => granica(policz(projekt).analiza.sprawdzenia, id);

function krok(projekt: Projekt, id: Parameters<typeof sladObliczen>[1], symbol: string): number {
  const w = analizuj(projekt);

  if (!w.ok) {
    throw new Error('Belka ma się policzyć.');
  }

  return jedyny(sladObliczen(w, id).filter((k) => k.symbol === symbol), `${id}, ${symbol}`).wynik;
}

const uzytecznaWBelce = (projekt = belka()): number => krok(projekt, 'zginanie', 'd');

const zPretami = (liczba: number, srednica: number) => (p: Projekt): void => {
  p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba, srednica, odX: 0, doX: L }];
};

const teowa = policz(belka((p) => {
  p.przekroj = { ksztalt: 'teowy', bw: B, h: H, bf: 1100, hf: 120, polka: 'gora' };
})).model;

const polka = (v: number, rodzaj: 'sciskana' | 'rozciagana' = 'sciskana') => {
  const [z, hf, zaStykiem, calosc] = [450, 120, 400, 1100];

  return istnieje(polaczeniePolki(teowa, { VEd: (v * z * hf * calosc) / zaStykiem / 1e3, z, styk: { rodzaj, strona: 'gora', hf, zaStykiem, calosc } }), 'połączenie półki');
};

const cotPolki = (cot: number, rodzaj: 'sciskana' | 'rozciagana'): number => {
  const v = (0.99 * NI * F_CD * cot) / (1 + cot ** 2);

  return (v * 120) / (F_YD * polka(v, rodzaj).AsfNaS);
};

const daneSlupa = (zmiany: Partial<Parameters<typeof slup>[0]> = {}) =>
  slup({ przekroj: { ksztalt: 'prostokat', b: B, h: B }, prety: zbrojenie(boki(2, 16), 35), zestawy: [zestaw(500, [10, 10])], ...zmiany });

const warunekSlupa = (id: string, zmiany: Partial<Parameters<typeof slup>[0]> = {}): number => granica(policzSlup(daneSlupa(zmiany)).sprawdzenia, id);

const kierunekSlupa = (N: number) =>
  jedyny(policzSlup(daneSlupa({ zestawy: [zestaw(N, [60, 60])], opcje: { ...OPCJE_SLUPA, metoda: 'sztywnosc' } })).zestawy, 'zestaw słupa').kierunki.pion;

function scinanieWSlupie(N: number, srednica: number) {
  const dane = daneSlupa({ prety: zbrojenie(boki(2, srednica), 35) });

  const w = scinanieSlupa(dane, geometriaSlupa(dane), zestaw(N, [0, 40]), 'pion', 1);

  const d = B - 35 - 8 - srednica / 2;

  return { naprezenie: (w.VRdc * 1e3) / (B * d), k: Math.min(2, 1 + Math.sqrt(200 / d)), ro: Math.min(0.02, (2 * Math.PI * srednica ** 2) / 4 / (B * d)) };
}

const daneStopy = (srednica = 16, zmiany: Partial<Parameters<typeof stopa>[0]> = {}) => stopa({
  L: 2, B: 2, h: 0.5, slup: { ksztalt: 'prostokat', L: 400, B: 400 }, zestawy: [zestawStopy(sily(1000))], zbrojenie: { L: { liczba: 10, srednica }, B: { liczba: 10, srednica } }, ...zmiany,
});

const warunekStopy = (id: string, zmiany: Partial<Parameters<typeof stopa>[0]> = {}): number => granica(policzStope(daneStopy(16, zmiany)).sprawdzenia, id);

const przebicie = (srednica: number) => istnieje(policzStope(daneStopy(srednica)).przebicie, 'przebicie');

const przebiciePlyty = ({ srodek, VEd }: { readonly srodek: PunktRzutu; readonly VEd: number }) => policzPrzebicie({
  pole: { srodek, bok: { L: 0.3, B: 0.3 }, promien: null }, rzut: { obrys: [{ L: 0, B: 0 }, { L: 10, B: 0 }, { L: 10, B: 10 }, { L: 0, B: 10 }], otwory: [] }, sila: { VEd, M: 'nieznany' }, beton: { fck: F_CK, fcd: F_CD, gammaC: GAMMA_C }, h: 300, d: 250, ro: 0.01, fyk: F_YK, fywd: F_YD,
});

const pretyNaPrzebicie = (VEd: number) => {
  const { zbrojenie: z } = przebiciePlyty({ srodek: { L: 5, B: 5 }, VEd });

  return istnieje(z.rodzaj === 'dobrane' ? z.prety : null, 'pręty na przebicie');
};

function odOstatniegoObwodu(): number {
  let [dwa, trzy] = [800, 1050];

  expect([dwa, trzy].map((V) => pretyNaPrzebicie(V).obwody.length)).toEqual([2, 3]);

  for (let i = 0; i < 40; i++) {
    const V = (dwa + trzy) / 2;

    if (pretyNaPrzebicie(V).obwody.length === 2) dwa = V;
    else trzy = V;
  }

  const { aOut, obwody } = pretyNaPrzebicie(dwa);

  return (1e3 * aOut - istnieje(obwody.at(-1), 'ostatni obwód').aMm) / 250;
}

const zUdzialuPretow = ({ v, k, ro, fck }: { readonly v: number; readonly k: number; readonly ro: number; readonly fck: number }): number => (v * GAMMA_C) / (k * Math.cbrt(100 * ro * fck));

const zNajmniejszej = ({ v, k, fck }: { readonly v: number; readonly k: number; readonly fck: number }): number => v / (k ** 1.5 * Math.sqrt(fck));

const nosnoscBezStrzemion = (liczba: number, srednica: number) => {
  const projekt = belka((p) => {
    zPretami(liczba, srednica)(p);
    p.zbrojenie.strzemiona = [];
  });

  const d = uzytecznaWBelce(projekt);

  return { v: (krok(projekt, 'scinanie', 'V_{Rd,c}') * 1e3) / (B * d), k: krok(projekt, 'scinanie', 'k'), ro: krok(projekt, 'scinanie', String.raw`\rho_l`), fck: F_CK };
};

function nosnoscScinaniaStopy(liczba: number, srednica: number) {
  const prety = { liczba, srednica };

  const { VRdc, d, Asl } = istnieje(policzStope(daneStopy(srednica, { L: 3, B: 3, h: 0.4, zbrojenie: { L: prety, B: prety } })).scinanie, 'ścinanie stopy');

  const [b, k] = [3000, Math.min(2, 1 + Math.sqrt(200 / d))];

  return { v: (VRdc * 1e3) / (b * d), k, ro: Math.min(0.02, Asl / (b * d)), fck: 25 };
}

const zKlasa = (klasa: KlasaBetonu) => (p: Projekt): void => {
  p.materialy.beton = klasa;
};

const niBelki = zDwochKlas((klasa) => krok(belka(zKlasa(klasa)), 'scinanie', String.raw`\nu`));

const wezelBelki = (osie: readonly number[]) => zDwochKlas((klasa, fck) =>
  (warunekBelki('docisk', belkaNaPodporach([...osie], osie.at(-1) ?? 0, [liniowe('g', 'G', 40, 0, osie.at(-1) ?? 0)], (p) => {
    zKlasa(klasa)(p);
    p.zbrojenie.strzemiona = [];
  })) * GAMMA_C) / fck);

const sciskanaBezStrzemion = (N: number): number => {
  const projekt = belka((p) => {
    p.zbrojenie.strzemiona = [];
  });

  const { model } = policz(projekt);

  return (nosnoscScinania(model, jedyny(model.sekcje, 'przekrój belki'), { VEd: 10, MEd: 10, TEd: 0, N: { min: -N, max: -N } }).VRdc * 1e3) / (B * uzytecznaWBelce(projekt));
};

const otulinaNa = (ekspozycja: KlasaEkspozycji, okresUzytkowania: 50 | 100, fck: number) =>
  otulinaBelki(belka((p) => {
    p.srodowisko = { ...p.srodowisko, ekspozycja, okresUzytkowania };
  }), fck);

const wWarunkuOtuliny = (okresUzytkowania: 50 | 100, beton: KlasaBetonu): number[] => SRODOWISKA.map((ekspozycja) => krok(belka((p) => {
  zKlasa(beton)(p);
  p.srodowisko = { ...p.srodowisko, ekspozycja, okresUzytkowania };
}), 'otulina', 'c_{min,dur}'));

const plytaNa = (ekspozycja: KlasaEkspozycji, fck: number) => {
  const plyta = nowaPlyta();

  return otulinaPlyty({ ...plyta, srodowisko: { ...plyta.srodowisko, ekspozycja } }, fck);
};

const [SLABY, MOCNY] = [20, 50];

const plytaGrubosci = (grubosc: number, rozstawPozaSrodkiem: number, id: string): number => {
  const plyta = nowaPlyta();

  const w = analizujPlyte({
    ...plyta, grubosc, belka: { ...plyta.belka, podpory: [0, 4.8].map((x, i) => ({ ...jedyny(plyta.belka.podpory.slice(i), 'podpora'), x })) },
    zbrojenie: {
      ...plyta.zbrojenie,
      prety: [
        { id: 'a', polozenie: 'dol', srednica: 12, rozstaw: rozstawPozaSrodkiem, odX: 0, doX: 1.5 }, { id: 'b', polozenie: 'dol', srednica: 12, rozstaw: 100, odX: 1.5, doX: 3.3 },
        { id: 'c', polozenie: 'dol', srednica: 12, rozstaw: rozstawPozaSrodkiem, odX: 3.3, doX: 4.8 },
      ],
    },
  });

  if (!w.ok) {
    throw new Error('Płyta ma się policzyć.');
  }

  return granica(w.analiza.sprawdzenia, id);
};

const smukloscK = (projekt: Projekt, przeslo: number): number => {
  const w = analizuj(projekt);

  if (!w.ok) {
    throw new Error('Belka ma się policzyć.');
  }

  const kroki = new Map(sladObliczen(w, `sgu-smuklosc-${przeslo}`).map((k) => [k.symbol, k.wynik]));

  const bezK = smukloscPodstawowa({ K: 1, fck: F_CK, ro: kroki.get(String.raw`\rho`) ?? 0, roPrim: 0 });

  return (kroki.get('(l/d)_0') ?? 0) / bezK;
};

const slaboZbrojona = (p: Projekt): void => {
  p.zbrojenie.prety = (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 2, srednica: 12, odX: 0, doX: p.belka.dlugosc }));
};

const bezOstrzezeniaOGrubymPrecie = (srednica: number): boolean => policz(belka(zPretami(3, srednica))).analiza.uwagi.every((u) => !u.tresc.includes('(8.8)'));

const grubyPret = (): number => Math.max(...Array.from({ length: 21 }, (_, i) => 20 + i).filter(bezOstrzezeniaOGrubymPrecie));

const wspolczynnikiWyjatkowe = wspolczynnikiMaterialow(PARAMETRY_PL, 'wyjatkowa');

const rozstawStopy = (h: number): number => rozstawPretow(daneStopy(16, { h }), 'L').max;

const rozstawWzdluzLawy = (h: number): number => rozstawPretow(daneStopy(16, { h, rodzaj: 'lawa', L: 1, slup: { ksztalt: 'prostokat', L: 1000, B: 250 } }), 'L').max;

const POMIARY: Readonly<Record<LiczoneW<'silnik'>, Pomiar>> = {
  gammaC: () => ({ belka: F_CK / krok(belka(), 'zginanie', 'f_{cd}'), slup: F_CK / materialySlupa(daneSlupa(), 'trwala').fcd, stopa: 25 / materialyStopy(daneStopy(), 'trwala').fcd }),
  gammaS: () => ({ belka: F_YK / krok(belka(), 'zginanie', 'f_{yd}'), strzemiona: F_YK / krok(belka(), 'scinanie', 'f_{ywd}'), slup: F_YK / materialySlupa(daneSlupa(), 'trwala').fyd, stopa: F_YK / materialyStopy(daneStopy(), 'trwala').fyd }),
  gammaCWyjatkowa: () => ({ wszedzie: wspolczynnikiWyjatkowe.gammaC, slup: F_CK / materialySlupa(daneSlupa(), 'wyjatkowa').fcd, stopa: 25 / materialyStopy(daneStopy(), 'wyjatkowa').fcd }),
  gammaSWyjatkowa: () => ({ wszedzie: wspolczynnikiWyjatkowe.gammaS, slup: F_YK / materialySlupa(daneSlupa(), 'wyjatkowa').fyd, stopa: F_YK / materialyStopy(daneStopy(), 'wyjatkowa').fyd }),
  gammaUzytkowalnosci: () => ({ beton: (0.45 * F_CK) / warunekBelki('sgu-beton-quasi-stala'), stal: (0.8 * F_YK) / warunekBelki('sgu-stal') }),
  najmocniejszyBeton: () => ({ badany: betonZBadan({ charakterystyczna: 200 }).fck }),
  starszyBeton: () => ({ poRoku: betonWWieku(BETON, 365, 'N').fck / F_CK }),
  alfaCC: () => ({ belka: (krok(belka(), 'zginanie', 'f_{cd}') * GAMMA_C) / F_CK, slup: (materialySlupa(daneSlupa(), 'trwala').fcd * GAMMA_C) / F_CK, stopa: (materialyStopy(daneStopy(), 'trwala').fcd * GAMMA_C) / 25 }),
  alfaCT: () => ({ polka: (polka(1).prog / 0.4) * (GAMMA_C / BETON.fctk005) }),
  klasaKonstrukcji: () => ({ belka: SRODOWISKA.map((e) => otulinaNa(e, 50, SLABY).klasaKonstrukcji).reduce((a, b) => (a === b ? a : Number.NaN)) }),
  klasaNaStoLat: () => ({ belka: otulinaNa('XC3', 100, SLABY).klasaKonstrukcji - otulinaNa('XC3', 50, SLABY).klasaKonstrukcji }),
  klasaPlyty: () => ({ plyta: otulinaNa('XC3', 50, SLABY).klasaKonstrukcji - plytaNa('XC3', SLABY).klasaKonstrukcji }),
  klasaMocnegoBetonu: () => ({ belka: otulinaNa('XC3', 50, SLABY).klasaKonstrukcji - otulinaNa('XC3', 50, MOCNY).klasaKonstrukcji }),
  mocnyBeton: () => ({ belka: SRODOWISKA.map((e) => [20, 25, 30, 35, 40, 45, 50].find((fck) => otulinaNa(e, 50, fck).klasaKonstrukcji < otulinaNa(e, 50, 12).klasaKonstrukcji) ?? Number.NaN) }),
  otulinaS2: () => ({ plyta: SRODOWISKA.map((e) => plytaNa(e, MOCNY).trwalosc) }),
  otulinaS3: () => ({ belka: SRODOWISKA.map((e) => otulinaNa(e, 50, MOCNY).trwalosc), warunek: wWarunkuOtuliny(50, 'C50/60'), plyta: SRODOWISKA.map((e) => plytaNa(e, SLABY).trwalosc) }),
  otulinaS4: () => ({ belka: SRODOWISKA.map((e) => otulinaNa(e, 50, SLABY).trwalosc), warunek: wWarunkuOtuliny(50, 'C20/25') }),
  otulinaS5: () => ({ belka: SRODOWISKA.map((e) => otulinaNa(e, 100, MOCNY).trwalosc), warunek: wWarunkuOtuliny(100, 'C50/60') }),
  otulinaS6: () => ({ belka: SRODOWISKA.map((e) => otulinaNa(e, 100, SLABY).trwalosc), warunek: wWarunkuOtuliny(100, 'C20/25') }),
  dodatekOtuliny: () => {
    const { wymagana, trwalosc, odchylka } = otulinaNa('XD3', 50, SLABY);

    return { belka: wymagana - trwalosc - odchylka };
  },
  odchylkaOtuliny: () => ({ belka: otulinaNa('XC1', 50, F_CK).odchylka, plyta: plytaNa('XC1', F_CK).odchylka }),
  otulinaNaPodlozu: () => ({ stopa: warunekStopy('otulinaStopy') }),
  otulinaNaGruncie: () => ({ stopa: warunekStopy('otulinaStopy', { zbrojenie: { wprostNaGruncie: true } }) }),
  przechyl: () => ({ slup: (kierunekSlupa(500).mimosrody.ei * 2) / 4000 }),
  smukloscGraniczna: () => {
    const { granica: wSlupie, A, B: BSlupa, C, n } = kierunekSlupa(500).smuklosc;

    const { model } = policz(belka());

    const sciskanie = mimosrodySciskania(model, model.x.map(() => -500), 1);

    const wBelce = smukloscW(istnieje(sciskanie, 'ściskanie belki').pion, 10);

    return { slup: (wSlupie * Math.sqrt(n)) / (A * BSlupa * C), belka: (wBelce.granica * Math.sqrt(wBelce.n)) / BEZ_DANYCH_ABC };
  },
  gammaCE: () => {
    const { sztywnosc: { Kc, EI } } = kierunekSlupa(500);

    const ramie = B / 2 - 35 - 8 - 8;

    const Is = 4 * ((Math.PI * 16 ** 2) / 4) * ramie ** 2;

    return {
      slup: (Kc * BETON.Ecm * (B ** 4 / 12)) / (EI * 1e9 - 200_000 * Is),
      belkaWBok: (BETON.Ecm * ((200 * B ** 3) / 12)) / sztywnoscBoczna(policz(belka()).model, 200, 'dol').EIz,
    };
  },
  scinanieZPretow: () => {
    const wSlupie = scinanieWSlupie(0, 25);

    return { belka: zUdzialuPretow(nosnoscBezStrzemion(4, 25)), slup: zUdzialuPretow({ ...wSlupie, v: wSlupie.naprezenie, fck: F_CK }), stopa: zUdzialuPretow(nosnoscScinaniaStopy(40, 12)) };
  },
  scinanieNajmniej: () => {
    const wSlupie = scinanieWSlupie(0, 6);

    return { belka: zNajmniejszej(nosnoscBezStrzemion(2, 8)), slup: zNajmniejszej({ ...wSlupie, v: wSlupie.naprezenie, fck: F_CK }), stopa: zNajmniejszej(nosnoscScinaniaStopy(10, 6)) };
  },
  scinanieOdSciskania: () => ({ belka: (sciskanaBezStrzemion(300) - sciskanaBezStrzemion(0)) / ((300 * 1e3) / (B * H)), slup: (scinanieWSlupie(300, 16).naprezenie - scinanieWSlupie(0, 16).naprezenie) / ((300 * 1e3) / B ** 2) }),
  ni: () => ({ belka: niBelki.przed }),
  niOdKlasy: () => ({ belka: niBelki.dzielnik }),
  cotThetaMin: () => ({ belka: cotKratownicy(teowa, { strzemion: 0.1, polowaBetonu: 10 }) }),
  cotThetaMax: () => ({ belka: krok(belka(undefined, 5), 'scinanie', String.raw`\cot\theta`) }),
  niKrzyzulca: () => {
    const projekt = belka();

    const cot = krok(projekt, 'scinanie', String.raw`\cot\theta`);

    return { belka: (krok(projekt, 'scinanie', 'V_{Rd,max}') * 1e3 * (cot + 1 / cot)) / (B * krok(projekt, 'scinanie', 'z') * NI * F_CD) };
  },
  polkaCotMin: () => {
    const v = polka(1).vRdmax;

    return { belka: (v * 120) / (F_YD * polka(v).AsfNaS) };
  },
  polkaSciskanaCotMax: () => ({ belka: cotPolki(2, 'sciskana') }),
  polkaRozciaganaCotMax: () => ({ belka: cotPolki(1.25, 'rozciagana') }),
  polkaBezPretow: () => ({ belka: polka(1).prog / F_CTD }),
  przebicieBezMomentu: () => ({ plyta: [{ L: 5, B: 5 }, { L: 0.15, B: 5 }, { L: 0.15, B: 0.15 }].map((srodek) => przebiciePlyty({ srodek, VEd: 100 }).moment.beta) }),
  przebicieOstatniObwod: () => ({ plyta: odOstatniegoObwodu() }),
  przebicieZPretow: () => {
    const { vRdc, k, ro } = przebicie(32);

    return { stopa: zUdzialuPretow({ v: vRdc, k, ro, fck: 25 }) };
  },
  przebicieNajmniej: () => {
    const { vRdc, k } = przebicie(6);

    return { stopa: zNajmniejszej({ v: vRdc, k, fck: 25 }) };
  },
  przebiciePrzyLicu: () => ({ stopa: przebicie(16).vRdMax / (0.6 * (1 - 25 / 250) * (25 / GAMMA_C)) }),
  niPrim: () => ({ skrajna: wezelBelki([0, 4]).dzielnik, posrednia: wezelBelki([0, 4, 8]).dzielnik }),
  wezelSciskany: () => ({ posrednia: wezelBelki([0, 4, 8]).przed }),
  wezelZeSciagiem: () => ({ skrajna: wezelBelki([0, 4]).przed }),
  naprezenieBetonu: () => ({ belka: warunekBelki('sgu-beton-charakterystyczna', belka((p) => {
    p.srodowisko = { ...p.srodowisko, ekspozycja: 'XD1' };
  })) / F_CK }),
  pelzanieLiniowe: () => ({ belka: warunekBelki('sgu-beton-quasi-stala') / F_CK }),
  naprezenieStali: () => ({ belka: warunekBelki('sgu-stal') / F_YK }),
  rysa: () => ({ belka: SRODOWISKA.map((e) => W_MAX_PL[e]) }),
  rozstawRysOdOtuliny: () => ({ belka: (rozstawRys({ c: 40, fi: 16, ro: 0.05, zebrowane: true }) - rozstawRys({ c: 20, fi: 16, ro: 0.05, zebrowane: true })) / 20 }),
  rozstawRysOdPretow: () => ({ belka: ((rozstawRys({ c: 20, fi: 32, ro: 0.05, zebrowane: true }) - rozstawRys({ c: 20, fi: 16, ro: 0.05, zebrowane: true })) * 0.05) / (0.8 * 0.5 * 16) }),
  smukloscSwobodnej: () => ({ belka: smukloscK(belka(slaboZbrojona), 1) }),
  smukloscSkrajnego: () => ({ belka: smukloscK(belkaNaPodporach([0, 6, 12, 18], 18, [liniowe('g', 'G', 20, 0, 18)], slaboZbrojona), 1) }),
  smukloscWewnetrznego: () => ({ belka: smukloscK(belkaNaPodporach([0, 6, 12, 18], 18, [liniowe('g', 'G', 20, 0, 18), sila('p', 'G', 9, 200)], slaboZbrojona), 2) }),
  smukloscWspornika: () => ({ belka: smukloscK(wspornik(2, [liniowe('g', 'G', 20, 0, 2)], slaboZbrojona), 1) }),
  odstepOdSrednicy: () => ({ wszedzie: minOdstepPretow(32, 8) / 32 }),
  odstepOdKruszywa: () => ({ wszedzie: minOdstepPretow(12, 32) - 32 }),
  giecieCienkich: () => ({ wykaz: prosty(1000, 16).srednicaGiecia / 16 }),
  giecieGrubych: () => ({ wykaz: prosty(1000, 20).srednicaGiecia / 20 }),
  grubyPret: () => ({ uwaga: grubyPret() }),
  minimumOdRysy: () => ({
    belka: (warunekBelki('zbrojenieMinimalne') * 100 * F_YK) / (B * uzytecznaWBelce() * BETON.fctm),
    plyta: (plytaGrubosci(200, 100, 'plyta-zbrojenieMinimalne') * 100 * F_YK) / (1000 * (200 - 20 - 6) * BETON.fctm),
    stopa: (warunekStopy('minimumStopy-L', { inne: { beton: BETON } }) * 100 * F_YK) / (2000 * (500 - 50 - 8) * BETON.fctm),
  }),
  minimumStale: () => {
    const slaba = belka(zKlasa('C12/15'));

    return { belka: (warunekBelki('zbrojenieMinimalne', slaba) * 100) / (B * uzytecznaWBelce(slaba)), stopa: (warunekStopy('minimumStopy-L', { inne: { beton: betonKlasy('C12/15') } }) * 100) / (2000 * (500 - 50 - 8)) };
  },
  najwiecejPretow: () => ({ belka: (warunekBelki('zbrojenieMaksymalne') * 100) / (B * H) }),
  goraPrzyPodporze: () => ({ belka: warunekBelki('pretyNadPodpora') / ((1.35 * 20 * L ** 2) / 8) }),
  dolDoPodpory: () => ({ belka: (warunekBelki('doprowadzeniePretow') * 100) / (4 * ((Math.PI * 20 ** 2) / 4)) }),
  najmniejStrzemion: () => ({ belka: ((warunekBelki('stopienStrzemion') / 100) * F_YK) / Math.sqrt(F_CK) }),
  strzemionaWzdluz: () => ({ belka: warunekBelki('rozstawStrzemion') / uzytecznaWBelce() }),
  ramionaWPoprzek: () => ({ belka: warunekBelki('rozstawRamion') / uzytecznaWBelce() }),
  ramionaNajdalej: () => ({ belka: warunekBelki('rozstawRamion', belka((p) => {
    p.przekroj = { ksztalt: 'prostokat', b: B, h: 1200 };
  })) }),
  plytaGlowne: () => ({ plyta: plytaGrubosci(120, 340, 'plyta-rozstawPretow') / 120 }),
  plytaGlowneNajdalej: () => ({ plyta: plytaGrubosci(200, 390, 'plyta-rozstawPretow') }),
  plytaGlowneWazne: () => ({ plyta: plytaGrubosci(120, 100, 'plyta-rozstawPretow') / 120, stopa: rozstawStopy(0.12) / 120 }),
  plytaGlowneWazneNajdalej: () => ({ plyta: plytaGrubosci(200, 100, 'plyta-rozstawPretow'), stopa: rozstawStopy(0.5) }),
  plytaRozdzielczeWazne: () => ({ plyta: plytaGrubosci(120, 100, 'plyta-rozstawRozdzielczych') / 120, lawa: rozstawWzdluzLawy(0.12) / 120 }),
  plytaRozdzielczeWazneNajdalej: () => ({ plyta: plytaGrubosci(200, 100, 'plyta-rozstawRozdzielczych'), lawa: rozstawWzdluzLawy(0.5) }),
  slupNajcienszyPret: () => ({ slup: warunekSlupa('srednicaPretowSlupa') }),
  slupMinimumOdSily: () => ({ slup: (warunekSlupa('zbrojenieMinimalneSlupa', { zestawy: [zestaw(2000)] }) * 100 * F_YD) / 2e6 }),
  slupMinimumStale: () => ({ slup: (warunekSlupa('zbrojenieMinimalneSlupa', { zestawy: [zestaw(100)] }) * 100) / B ** 2 }),
  slupNajwiecej: () => ({ slup: (warunekSlupa('zbrojenieMaksymalneSlupa') * 100) / B ** 2 }),
  slupStrzemionaOdSrednicy: () => ({ slup: warunekSlupa('rozstawStrzemionSlupa', { prety: zbrojenie(boki(2, 12), 35) }) / 12 }),
  slupStrzemionaOdBoku: () => ({ slup: warunekSlupa('rozstawStrzemionSlupa', { prety: zbrojenie(boki(2, 25), 35) }) / B }),
  slupStrzemionaNajdalej: () => ({ slup: warunekSlupa('rozstawStrzemionSlupa', { przekroj: { ksztalt: 'prostokat', b: 600, h: 600 }, prety: zbrojenie(boki(2, 25), 35) }) }),
  stopaNajcienszyPret: () => ({ stopa: warunekStopy('srednicaStopy') }),
  stopaBezStrzemion: () => ({ stopa: NACISK_GRUNTU_BEZ_STRZEMION_MPA }),
  strzemionaWStopie: () => ({ stopa: policzStope(daneStopy()).polaczenie.strzemiona.srednica }),
  betonZGotowejKonstrukcji: () => ({ uwaga: GAMMA_C_Z_BADAN.mnoznik }),
  gammaCNajmniej: () => ({ uwaga: GAMMA_C_Z_BADAN.najmniej }),
  klasaDoSrodowiska: () => ({ belka: SRODOWISKA.map((e) => warunekBelki('klasaBetonu', belka((p) => {
    p.srodowisko = { ...p.srodowisko, ekspozycja: e };
  }))) }),
};

const LISTA_Z_NORMY = `
  2.3.3(3) 2.4.2.1(1) 2.4.2.2(1) 2.4.2.2(2) 2.4.2.2(3) 2.4.2.3(1) 2.4.2.4(1) 2.4.2.4(2) 2.4.2.5(2) 3.1.2(2)P 3.1.2(4) 3.1.6(1)P 3.1.6(2)P 3.2.2(3)P 3.2.7(2) 3.3.4(5) 3.3.6(7)
  4.4.1.2(3) 4.4.1.2(5) 4.4.1.2(6) 4.4.1.2(7) 4.4.1.2(8) 4.4.1.2(13) 4.4.1.3(1)P 4.4.1.3(3) 4.4.1.3(4) 5.1.3(1)P 5.2(5) 5.5(4) 5.6.3(4) 5.8.3.1(1) 5.8.3.3(1) 5.8.3.3(2) 5.8.5(1) 5.8.6(3)
  5.10.1(6) 5.10.2.1(1)P 5.10.2.1(2) 5.10.2.2(4) 5.10.2.2(5) 5.10.3(2) 5.10.8(2) 5.10.8(3) 5.10.9(1)P 6.2.2(1) 6.2.2(6) 6.2.3(2) 6.2.3(3) 6.2.4(4) 6.2.4(6) 6.4.3(6) 6.4.4(1) 6.4.5(3) 6.4.5(4)
  6.5.2(2) 6.5.4(4) 6.5.4(6) 6.8.4(1) 6.8.4(5) 6.8.6(1) 6.8.6(3) 6.8.7(1) 7.2(2) 7.2(3) 7.2(5) 7.3.1(5) 7.3.2(4) 7.3.4(3) 7.4.2(2) 8.2(2) 8.3(2) 8.6(2) 8.8(1)
  9.2.1.1(1) 9.2.1.1(3) 9.2.1.2(1) 9.2.1.4(1) 9.2.2(4) 9.2.2(5) 9.2.2(6) 9.2.2(7) 9.2.2(8) 9.3.1.1(3) 9.5.2(1) 9.5.2(2) 9.5.2(3) 9.5.3(3) 9.6.2(1) 9.6.3(1) 9.7(1)
  9.8.1(3) 9.8.2.1(1) 9.8.3(1) 9.8.3(2) 9.8.4(1) 9.8.5(3) 9.10.2.2(2) 9.10.2.3(3) 9.10.2.3(4) 9.10.2.4(2) 11.3.5(1)P 11.3.5(2)P 11.3.7(1) 11.6.1(1) 11.6.1(2) 11.6.2(1) 11.6.4.1(1) 12.3.1(1) 12.6.3(2)
  A.2.1(1) A.2.1(2) A.2.2(1) A.2.2(2) A.2.3(1) C.1(1) C.1(3) E.1(2) J.1(2) J.2.2(2) J.3(2) J.3(3)
`.trim().split(/\s+/u);

const liczone: readonly ParametrKrajowy[] = Object.values(PARAMETRY_LICZONE);

const pominiete = PARAMETRY_POMINIETE.flatMap(({ parametry }) => parametry);

const punkty = (parametry: readonly ParametrKrajowy[]): Set<string> => new Set(parametry.map(({ punkt }) => punkt));

describe('tabela parametrów krajowych', () => {
  it('ma każdy ze 121 punktów, w których norma pozwala krajowi wybrać, i żadnego innego', () => {
    expect(LISTA_Z_NORMY).toHaveLength(121);
    expect([...punkty([...liczone, ...pominiete])].toSorted()).toEqual(LISTA_Z_NORMY.toSorted());
  });

  it('inną wartość niż zalecana ma tylko punkt, który zmienia załącznik krajowy', () => {
    const zmienione = punkty([...liczone, ...pominiete].filter(({ zalecana, polska }) => String(zalecana) !== String(polska)));

    const zWlasnymPunktem = Object.keys(PUNKTY_ZALACZNIKA).filter((punkt) => punkt !== '3.2.2(3)P');

    expect([...zmienione].toSorted()).toEqual(zWlasnymPunktem.toSorted());
  });

  it('zdanie na ekranie podaje punkt załącznika i jego wydanie', () => {
    expect(wZalaczniku('9.5.2(1)')).toBe('NA.2.7 w Ap3:2018');
  });

  it('punkt opisany jako pominięty nie jest nigdzie liczony', () => {
    const tylkoPominiete = [...punkty(pominiete)].flatMap((punkt) => (punkty(liczone).has(punkt) ? [] : [punkt.replace(/P$/u, '')]));

    const wKodzie = globSync('pakiety/{silnik,powierzchnie,uklady,strop}/src/**/*.ts').flatMap((plik) =>
      [...readFileSync(plik, 'utf8').matchAll(/\bpunkt: *['"`]([^'"`]+)['"`]/gu)].flatMap(([, tekst = '']) =>
        tylkoPominiete.flatMap((punkt) => (tekst.split(/[ ,]+/u).includes(punkt) ? [`${plik}: ${punkt}`] : []))));

    expect(wKodzie, 'przenieś ten punkt do PARAMETRY_LICZONE i dopisz pomiar').toEqual([]);
  });

  it('żadna stal nie jest mocniejsza, niż pozwala 3.2.2(3)P', () => {
    const najwiecej = Number(istnieje(pominiete.find(({ punkt }) => punkt === '3.2.2(3)P'), 'granica f_yk').polska);

    expect(Math.max(...Object.values(STALE).map(({ fyk }) => fyk))).toBeLessThanOrEqual(najwiecej);
  });
});

describe('silnik liczy z polskimi parametrami', () => {
  const tabela = new Map<string, ParametrLiczony>(Object.entries(PARAMETRY_LICZONE));

  it.each(Object.entries(POMIARY))('%s', (id, pomiar) => {
    porownajPomiary(pomiar, istnieje(tabela.get(id), id).polska);
  });
});

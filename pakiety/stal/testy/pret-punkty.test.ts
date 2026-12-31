import { describe, expect, it } from 'vitest';
import { wymagane } from '@strzemie/silnik/wspolne';
import { krokiPreta } from '../src/pret-kroki.ts';
import { sprawdzeniaPreta } from '../src/pret-sprawdzenia.ts';
import { policzPret, type PretStalowy } from '../src/pret.ts';
import { przekrojStalowy, type PrzekrojStalowy } from '../src/przekroj-stalowy.ts';
import { przekrojDwuteowy, type PrzekrojDwuteowy } from '../src/przekroj.ts';
import type { NazwaSily, Wielomian } from '../src/sily-preta.ts';

const [E, G, FY] = [210_000, 81_000, 235];

const profil = (nazwa: string): PrzekrojDwuteowy => wymagane(przekrojDwuteowy(nazwa) ?? undefined, `profil ${nazwa}`);

const IPE = profil('IPE 300');

const SMUKLY: PrzekrojDwuteowy = { ...IPE, tw: 3, A: IPE.A - (IPE.h - 2 * IPE.tf) * (IPE.tw - 3) };

const BEZ_SIL: Readonly<Record<NazwaSily, Wielomian>> = { N: [], Vz: [], Vy: [], My: [], Mz: [], T: [] };

const UGIECIE = { mm: 5, graniczneMm: 16, xM: 2, mianownik: 250 } as const;

const L = 4;

const pret = (sily: Partial<Record<NazwaSily, Wielomian>>, reszta: Partial<PretStalowy> = {}): PretStalowy => ({
  przekroj: IPE, gatunek: 'S235', dlugoscM: L, zestawy: [{ nazwa: 'Z', przedzialy: [{ odM: 0, dlugoscM: L, sily: { ...BEZ_SIL, ...sily } }] }], ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'os', metoda: 'walcowane',
  wyboczenieWPionie: { dlugoscM: L, przechylowe: false }, konce: ['widelki', 'widelki'], ...reszta,
});

function kroki(p: PretStalowy) {
  const wynik = policzPret(p);

  return krokiPreta(p, wynik, UGIECIE, sprawdzeniaPreta(p, wynik, UGIECIE));
}

const [SCISKANY, ROZCIAGANY, SCINANY, SKRECANY] = [pret({ N: [-300] }), pret({ N: [200], My: [30] }), pret({ Vz: [260], My: [20, 0] }), pret({ T: [0.6], Vz: [40], My: [10] })];

const ZGINANY = pret({ My: [60] });

const OGOLNIE = pret({ My: [60] }, { metoda: 'ogolna' });

const WSZYSTKO = pret({ N: [-300], My: [40], Mz: [5] });

const KREPY = pret({ N: [-300], My: [40] }, { wyboczenieWPionie: { dlugoscM: 0.5, przechylowe: false } });

const SMUKLY_SCINANY = pret({ Vz: [100], My: [90] }, { przekroj: SMUKLY });

const SMUKLY_SCISKANY = pret({ N: [-100] }, { przekroj: SMUKLY });

const [HW, C] = [IPE.h - 2 * IPE.tf, IPE.h - 2 * IPE.tf - 2 * IPE.r];

const AV = IPE.A - 2 * IPE.b * IPE.tf + (IPE.tw + 2 * IPE.r) * IPE.tf;

const VPL = (AV * FY) / Math.sqrt(3) / 1e3;

const RHO = ((2 * 260) / VPL - 1) ** 2;

const euler = (I: number, dlugosc: number): number => (Math.PI ** 2 * E * I) / (dlugosc * 1000) ** 2 / 1e3;

function chi(lambda: number, { alfa, poczatek = 0.2, beta = 1 }: { alfa: number; poczatek?: number; beta?: number }): number {
  const fi = 0.5 * (1 + alfa * (lambda - poczatek) + beta * lambda ** 2);

  return 1 / (fi + Math.sqrt(fi ** 2 - beta * lambda ** 2));
}

const NPL = (IPE.A * FY) / 1e3;

const LAMBDA_Y = Math.sqrt(NPL / euler(IPE.Iy, L));

const CHI_Z = chi(Math.sqrt(NPL / euler(IPE.Iz, L)), { alfa: 0.34 });

const MPL = (IPE.WplY * FY) / 1e6;

const MCR = (euler(IPE.Iz, L) * Math.sqrt(IPE.Iw / IPE.Iz + (G * IPE.It) / (euler(IPE.Iz, L) * 1e3))) / 1e3;

const LAMBDA_LT = Math.sqrt(MPL / MCR);

const NY = 300 / (chi(LAMBDA_Y, { alfa: 0.21 }) * NPL);

const LAMBDA_P = C / 3 / (28.4 * 2);

const LAMBDA_W = HW / (86.4 * 3);

const VBW = ((0.83 / LAMBDA_W) * FY * HW * 3) / Math.sqrt(3) / 1e3;

const PUNKTY: readonly (readonly [string, string, PretStalowy, number])[] = [
  ['6.2.4(2) (6.10), przy rozciąganiu tak samo 6.2.3 i 6.2.4', 'N_{c,Rd}', ROZCIAGANY, NPL],
  ['6.2.5(2) (6.13), warunek 6.2.5', 'M_{y,Rd}', ZGINANY, MPL],
  ['6.2.6(3)', 'A_{v,z}', SCINANY, AV / 100],
  ['6.2.6(2) (6.18), warunek 6.2.6', 'V_{pl,z,Rd}', SCINANY, VPL],
  ['6.2.6(4) (6.19)', String.raw`\tau_{Rd}`, SKRECANY, FY / Math.sqrt(3)],
  ['6.2.6(6)', String.raw`\tfrac{h_w}{t_w}`, SCINANY, HW / IPE.tw],
  ['6.2.7(9) (6.26)', 'V_{pl,T,z,Rd}', SKRECANY, VPL * Math.sqrt(1 - Math.abs(wSrodniku(SKRECANY)) / ((1.25 * FY) / Math.sqrt(3)))],
  ['6.2.8(3)', String.raw`\rho_{z}`, SCINANY, RHO],
  ['6.2.8(5) (6.30)', 'M_{y,Rd}', SCINANY, ((IPE.WplY - (RHO * (HW * IPE.tw) ** 2) / (4 * IPE.tw)) * FY) / 1e6],
  ['6.2.9.1(5) (6.36)', 'M_{N,y,Rd}', WSZYSTKO, Math.min(MPL, (MPL * (1 - 300 / NPL)) / (1 - 0.5 * Math.min(0.5, (IPE.A - 2 * IPE.b * IPE.tf) / IPE.A)))],
  ['6.2.9.1(6)', String.raw`\beta`, WSZYSTKO, Math.max(1, (5 * 300) / NPL)],
  ['6.3.1.2(1)', 'N_{cr,y}', SCISKANY, euler(IPE.Iy, L)],
  ['6.3.1.2(1) (6.49)', String.raw`\chi_z`, SCISKANY, CHI_Z],
  ['6.3.1.2(4)', String.raw`\chi_y`, KREPY, 1],
  ['6.3.1.1(3) (6.47), warunek 6.3.1.1', 'N_{b,Rd}', SCISKANY, CHI_Z * NPL],
  ['6.3.2.2(2)', 'M_{cr}', ZGINANY, MCR],
  ['6.3.2.2(1)', String.raw`\bar\lambda_{LT}`, ZGINANY, LAMBDA_LT],
  ['6.3.2.3(1) (6.57)', String.raw`\chi_{LT}`, ZGINANY, chi(LAMBDA_LT, { alfa: 0.34, poczatek: 0.4, beta: 0.75 })],
  ['6.3.2.2(1) (6.56)', String.raw`\chi_{LT}`, OGOLNIE, chi(LAMBDA_LT, { alfa: 0.21 })],
  ['6.3.2.3(2)', 'f', ZGINANY, 1],
  ['6.3.2.1(3) (6.55), warunek 6.3.2.1', 'M_{b,Rd}', OGOLNIE, chi(LAMBDA_LT, { alfa: 0.21 }) * MPL],
  ['6.3.3(4)', 'n_y', WSZYSTKO, NY],
  ['6.3.3(5), tabl. 6.7', 'M_{z,Rk}', WSZYSTKO, (IPE.WplZ * FY) / 1e6],
  ['EN 1993-1-5, 4.4(2)', String.raw`\bar\lambda_{p,w}`, SMUKLY_SCISKANY, LAMBDA_P],
  ['EN 1993-1-5, 4.3(3)', 'A_{eff}', SMUKLY_SCISKANY, (SMUKLY.A - (1 - (LAMBDA_P - 0.22) / LAMBDA_P ** 2) * C * 3) / 100],
  ['EN 1993-1-5, 5.3(3) (5.5)', String.raw`\bar\lambda_w`, SMUKLY_SCINANY, LAMBDA_W],
  ['EN 1993-1-5, 5.3(1)', String.raw`\chi_w`, SMUKLY_SCINANY, 0.83 / LAMBDA_W],
  ['EN 1993-1-5, 5.2(1) (5.2)', 'V_{bw,Rd}', SMUKLY_SCINANY, VBW],
  ['EN 1993-1-5, 5.5(1) (5.10)', String.raw`\bar\eta_3`, SMUKLY_SCINANY, 100 / VBW],
  ['EN 1993-1-5, 7.1(1)', String.raw`\bar\eta_1`, SMUKLY_SCINANY, 90 / MPL],
];

const zTablic = (nazwa: string): PrzekrojStalowy => wymagane(przekrojStalowy(nazwa) ?? undefined, nazwa);

const [RURA, KOLO, CEOWNIK] = [zTablic('RP 200x100x8'), zTablic('RO 168.3x5'), zTablic('UPE 200')];

const CIENKA = { ...KOLO, ...(KOLO.rodzaj === 'ruraOkragla' && { t: 1.5 }) };

const zProfilem = (przekroj: PrzekrojStalowy, sily: Partial<Record<NazwaSily, Wielomian>>, reszta: Partial<PretStalowy> = {}): PretStalowy => pret(sily, { przekroj, ...reszta });

const [NPL_RURY, NPL_KOLA] = [(RURA.A * FY) / 1e3, (KOLO.A * FY) / 1e3];

const INNE_KSZTALTY: typeof PUNKTY = [
  ['6.2.9.1(5) (6.39)', 'M_{N,y,Rd}', zProfilem(RURA, { N: [-0.4 * NPL_RURY], My: [20] }), Math.min(1, 0.6 / (1 - 0.5 * Math.min(0.5, (RURA.A - 2 * 100 * 8) / RURA.A))) * ((RURA.WplY * FY) / 1e6)],
  ['6.2.9.1(6), rura okrągła', 'M_{N,y,Rd}', zProfilem(KOLO, { N: [-0.4 * NPL_KOLA], My: [10] }), (1 - 0.4 ** 1.7) * (((168.3 ** 3 - 158.3 ** 3) / 6) * FY) / 1e6],
  ['6.2.7(9) (6.28)', 'V_{pl,T,z,Rd}', zProfilem(RURA, { T: [10], Vz: [50], My: [5] }), (1 - 10e6 / 251e3 / (FY / Math.sqrt(3))) * (((RURA.A * 200) / 300) * (FY / Math.sqrt(3))) / 1e3],
  ['6.2.2.5(5), rura z tak cienką ścianką jak 168,3 × 1,5', 'A_{eff}', zProfilem(CIENKA, { N: [-100] }), (KOLO.A / 100) * Math.sqrt(90 / (168.3 / 1.5))],
  ['6.3.1.4(2), ceownik wygina się i skręca naraz', 'N_{cr,z}', zProfilem(CEOWNIK, { N: [-100] }, { ktoTrzyma: { rodzaj: 'belki', gdzieM: [1, 2, 3] }, wyboczenieWPionie: { dlugoscM: 10, przechylowe: false } }), 1 / (1 / euler(CEOWNIK.Iy, 10) + 1 / nSkretneNaMetr())],
];

function nSkretneNaMetr(): number {
  return (G * CEOWNIK.It + (Math.PI ** 2 * E * CEOWNIK.Iw) / 1000 ** 2) / ((CEOWNIK.Iy + CEOWNIK.Iz) / CEOWNIK.A + 54.1 ** 2) / 1e3;
}

function wSrodniku(p: PretStalowy): number {
  const { sily } = policzPret(p).przekroje.scinanieZ;

  return (sily.swobodne * IPE.tw) / IPE.It;
}

describe('każdy punkt normy daje liczbę policzoną obok, z jego wzoru', () => {
  it.each([...PUNKTY, ...INNE_KSZTALTY])('%s: %s', (_, symbol, p, ma) => {
    const krok = kroki(p).flatMap((g) => g.kroki).find((k) => k.symbol === symbol);

    expect(wymagane(krok, `krok ${symbol}`).wynik / ma).toBeCloseTo(1, 3);
  });

  it('6.2.7(1), 6.2.7(2) i 6.2.7(4): przy zablokowanym spaczeniu cały moment skręcający niosą pasy, a na swobodnym końcu prawie cały idzie w skręcanie swobodne', () => {
    const wspornik = pret({ T: [0.6] }, { konce: ['utwierdzony', 'wolny'] });
    const naprezenia = new Map(kroki(wspornik).flatMap((g) => g.kroki).map((k) => [k.symbol, k.wynik]));
    const { spaczeniowe, swobodne } = policzPret(wspornik).przekroje.skrecanie.sily;

    expect(Math.abs(spaczeniowe + swobodne)).toBeCloseTo(0.6e6, 0);
    expect(naprezenia.get(String.raw`\tau_{t,Ed}`)).toBeCloseTo((Math.abs(swobodne) * IPE.tf) / IPE.It, 6);
    expect(naprezenia.get(String.raw`\tau_{w,Ed}`)).toBeCloseTo((Math.abs(spaczeniowe) * 6) / (4 * IPE.b * IPE.tf * (IPE.h - IPE.tf)), 1);
    expect(naprezenia.get(String.raw`\tau_{Ed}`)).toBeCloseTo((naprezenia.get(String.raw`\tau_{t,Ed}`) ?? 0) + (naprezenia.get(String.raw`\tau_{w,Ed}`) ?? 0), 9);
  });

  it.each([[5, 1200, 172], [6.3, 1470, 208], [8, 1800, 251], [10, 2160, 295], [12.5, 2540, 341]])('rura 200 × 100 × %d ma I_t i W_t z tablic PN-EN 10210-2', (t, It, Wt) => {
    const p = wymagane(przekrojStalowy(`RP 200x100x${t}`) ?? undefined, 'rura');

    expect(p.It / 1e4 / It).toBeCloseTo(1, 2);
    expect('wskaznikSkrecania' in p && p.wskaznikSkrecania / 1e3 / Wt).toBeCloseTo(1, 2);
  });

  it('6.2.9.2 i 6.2.9.3: w klasie 3 i 4 udziały sił dodają się wprost', () => {
    const w = policzPret({ ...WSZYSTKO, przekroj: SMUKLY }).przekroje.lacznie;
    const Aeff = SMUKLY.A - (1 - (LAMBDA_P - 0.22) / LAMBDA_P ** 2) * C * 3;

    expect(w.wynik.klasa.klasa).toBe(4);
    expect(w.wytezenie).toBeCloseTo(300e3 / (Aeff * FY) + 40e6 / (IPE.WelY * FY) + 5e6 / (IPE.WelZ * FY), 6);
  });
});

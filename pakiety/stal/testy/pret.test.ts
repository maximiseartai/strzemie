import { describe, expect, it } from 'vitest';
import { wymagane } from '@strzemie/silnik/wspolne';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { policzBelke } from '../src/belka.ts';
import { E_MPA, G_MPA } from '../src/gatunki.ts';
import { metodaDruga, metodaPierwsza, type ElementSciskanyIZginany } from '../src/interakcja.ts';
import { policzPret, type PretStalowy } from '../src/pret.ts';
import { przekrojDwuteowy, przekrojeSerii, SERIE_BELEK, type PrzekrojDwuteowy } from '../src/przekroj.ts';
import type { NazwaSily, Wielomian, ZestawSilPreta } from '../src/sily-preta.ts';
import { rozdzielSkrecanie } from '../src/skrecanie.ts';
import { momentKrytycznyStaly, silaEulera, silaSkretna, wyboczenie } from '../src/wyboczenie.ts';

const KNM = 1e6;

const profil = (nazwa: string): PrzekrojDwuteowy => wymagane(przekrojDwuteowy(nazwa) ?? undefined, `profil ${nazwa}`);

const BEZ_SIL: Readonly<Record<NazwaSily, Wielomian>> = { N: [], Vz: [], Vy: [], My: [], Mz: [], T: [] };

const rowne = (q: number, L: number): Partial<Record<NazwaSily, Wielomian>> => ({ Vz: [(q * L) / 2, -q], My: [0, (q * L) / 2, -q / 2] });

const zestaw = (L: number, sily: Partial<Record<NazwaSily, Wielomian>>): ZestawSilPreta => ({ nazwa: 'Z', przedzialy: [{ odM: 0, dlugoscM: L, sily: { ...BEZ_SIL, ...sily } }] });

const pret = (nazwa: string, L: number, sily: Partial<Record<NazwaSily, Wielomian>>, reszta: Partial<PretStalowy> = {}): PretStalowy => ({
  przekroj: profil(nazwa), gatunek: 'S235', dlugoscM: L, zestawy: [zestaw(L, sily)], ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'gornyPas', metoda: 'walcowane', wyboczenieWPionie: { dlugoscM: L, przechylowe: false }, konce: ['widelki', 'widelki'], ...reszta,
});

const blisko = (jest: number, ma: number, co: string, odchylka: number): void => expect(Math.abs(jest / ma - 1), `${co}: ${jest} wobec ${ma}`).toBeLessThan(odchylka);

describe('ściskanie z wyboczeniem, 6.3.1', () => {
  it('SX002: HEA 260 na 10,5 m, trzymany z boku co 3,5 m, przenosi 1193 kN', () => {
    const { statecznosc: s } = policzPret(pret('HEA 260', 10.5, { N: [-1000] }, { ktoTrzyma: { rodzaj: 'belki', gdzieM: [3.5, 7] } }));

    blisko(s.wPionie.Ncr / 1e3, 1964.5, 'N_cr,y', 0.003);
    blisko(s.wPionie.lambda, 1.019, 'smukłość y', 0.002);
    blisko(s.wPionie.chi, 0.585, 'χ_y', 0.003);
    blisko((s.wPionie.chi * s.nosnosci.NRd) / 1e3, 1193, 'N_b,Rd', 0.003);
  });

  it('gdy płyta trzyma sam górny pas, słup skręca się wokół tego pasa, ze wzoru dla wymuszonej osi obrotu', () => {
    for (const [nazwa, L] of [['HEA 260', 10.5], ['IPE 400', 8]] as const) {
      const p = profil(nazwa);
      const [a, Lmm] = [p.h / 2, L * 1000];
      const wymuszona = (G_MPA * p.It + ((Math.PI / Lmm) ** 2) * E_MPA * (p.Iw + p.Iz * a ** 2)) / ((p.Iy + p.Iz) / p.A + a ** 2);

      blisko(policzPret(pret(nazwa, L, { N: [-10] }, { ktoTrzyma: { rodzaj: 'plyta' } })).statecznosc.zBoku.Ncr, wymuszona, nazwa, 1e-3);
    }
  });

  it('bez stężeń siła krytyczna z energii to mniejsza z sił giętnej i skrętnej', () => {
    for (const [nazwa, L] of [['IPE 300', 6], ['HEB 200', 3], ['HEB 300', 1.5], ['HEA 200', 5]] as const) {
      const p = profil(nazwa);

      blisko(policzPret(pret(nazwa, L, { N: [-10] })).statecznosc.zBoku.Ncr, Math.min(silaEulera(p.Iz, L * 1000), silaSkretna(p, L * 1000)), `${nazwa}, ${L} m`, 1e-3);
    }
  });

  it('smukły środnik przy ściskaniu ma klasę 4 i liczy się tylko jego część', () => {
    const { statecznosc: s } = policzPret(pret('IPE 600', 4, { N: [-500] }, { gatunek: 'S355' }));
    const { srodnik } = wymagane(s.pole ?? undefined, 'pole współpracujące');
    const lambda = 514 / 12 / (28.4 * Math.sqrt(235 / 355) * 2);

    expect(s.klasa.klasa).toBe(4);
    expect(srodnik.rho).toBeCloseTo((lambda - 0.22) / lambda ** 2, 6);
    blisko(s.nosnosci.NRd, (profil('IPE 600').A - (1 - srodnik.rho) * 514 * 12) * 355, 'N_c,Rd', 1e-9);
  });
});

describe('ściskanie ze zginaniem, 6.3.3', () => {
  const p = profil('IPE 500');
  const [L, fy] = [3750, 235];
  const [NRd, MyRd, MzRd] = [p.A * fy, p.WplY * fy, p.WplZ * fy];
  const [y, z] = [wyboczenie(NRd, silaEulera(p.Iy, L), 'a'), wyboczenie(NRd, silaEulera(p.Iz, L), 'b')];

  const zeZwichrzeniem = (LT: number): ElementSciskanyIZginany => ({
    przekroj: p, klasa: 1, sily: { N: 500e3, My: 200 * KNM, Mz: 25 * KNM }, nosnosci: { NRd, MyRd, MzRd }, chi: { y: y.chi, z: z.chi, LT }, C1: 1.2,
    lambda: { y: y.lambda, z: z.lambda, LT0: Math.sqrt(MyRd / momentKrytycznyStaly(p, L)) }, krytyczne: { Ny: y.Ncr, Nz: z.Ncr, NT: silaSkretna(p, L) },
  });

  it('ECCS nr 119, przykład 5, metoda 2 z załącznika B (tablice B.1, B.2 i B.3): te same współczynniki i wytężenia', () => {
    const w = metodaDruga(zeZwichrzeniem(0.867), { Cmy: 0.925, Cmz: 0.6, CmLT: 0.925 });

    for (const [co, ma] of [['kyy', 0.924], ['kyz', 0.489], ['kzy', 0.961], ['kzz', 0.815], ['wzgledemY', 0.752], ['wzgledemZ', 0.974]] as const) blisko(w[co], ma, co, 0.002);
  });

  it('ECCS nr 119, przykład 5, metoda 1 z załącznika A (tablice A.1 i A.2)', () => {
    const w = wymagane(metodaPierwsza(zeZwichrzeniem(0.826), { Cmy0: 0.999, Cmz0: 0.771 }) ?? undefined, 'metoda 1');

    for (const [co, ma] of [['Cyy', 0.981], ['Cyz', 0.863], ['Czy', 0.843], ['Czz', 1.014], ['wzgledemY', 0.964], ['wzgledemZ', 0.87]] as const) blisko(w[co], ma, co, 0.005);
  });

  it('cały pręt z tymi siłami daje te same wytężenia co przykład, gdy liczy sam moment krytyczny i współczynniki', () => {
    const { statecznosc: s } = policzPret(pret('IPE 500', 3.75, { N: [-500], ...rowne((8 * 200) / 3.75 ** 2, 3.75), Mz: [25, -25 / 3.75] }, { obciazenieNa: 'os' }));

    blisko(s.momenty.Cmy, 0.95, 'C_my', 1e-6);
    blisko(s.momenty.Cmz, 0.6, 'C_mz', 1e-6);
    blisko(s.metodaDruga.wzgledemZ, 0.974, 'względem z', 0.04);
    blisko(s.metodaPierwsza?.wzgledemY ?? 0, 0.964, 'względem y, metoda 1', 0.05);
  });
});

describe('skręcanie ze spaczeniem, 6.2.7', () => {
  const UKC = { It: 57.6e4, Iw: 0.562e12 };

  it('SCI P385, przykład 1: siła 100 kN w środku na mimośrodzie 75 mm', () => {
    const punkty = rozdzielSkrecanie(UKC, { odcinki: [{ od: 0, do: 2000, T: () => 3.75 * KNM }, { od: 2000, do: 4000, T: () => -3.75 * KNM }], konce: ['swobodny', 'swobodny'] });
    const najwiekszy = Math.max(...punkty.map((q) => Math.abs(q.bimoment)));

    blisko(najwiekszy / (254.1 - 14.2) / KNM, 21.1, 'moment w pasie', 0.005);
    blisko(Math.max(...punkty.map((q) => Math.abs(q.obrot))), 0.053, 'obrót', 0.03);
    blisko(wymagane(punkty[0], 'początek').swobodne / KNM, 1.78, 'skręcanie swobodne', 0.005);
  });

  it('suma obu części to cały moment skręcający, a na wolnym końcu bimoment jest zerem', () => {
    for (const konce of [['swobodny', 'swobodny'], ['zablokowany', 'swobodny'], ['zablokowany', 'zablokowany']] as const) {
      const punkty = rozdzielSkrecanie(UKC, { odcinki: [{ od: 0, do: 3000, T: (x) => 4 * KNM - 2000 * x }], konce });

      for (const q of punkty) expect(Math.abs(q.swobodne + q.spaczeniowe - (4 * KNM - 2000 * q.x)), `x = ${q.x}`).toBeLessThan(1);

      if (konce[1] === 'swobodny') expect(punkty.at(-1)?.bimoment).toBeCloseTo(0, 6);
    }
  });
});

describe('cały pręt', () => {
  it('zwykła belka z równym obciążeniem daje to samo co dotychczasowy rachunek belki', () => {
    for (const [nazwa, L, q] of [['IPE 300', 6, 20], ['HEA 200', 5, 15], ['IPE 450', 9, 30]] as const) {
      const w = policzPret(pret(nazwa, L, rowne(q, L)));
      const belka = policzBelke({ rozpietoscM: L, przekroj: profil(nazwa), gatunek: 'S235', obliczenioweKNm: q, charakterystyczneKNm: q, ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'gornyPas', metoda: 'walcowane', ugiecieGraniczne: 250 });

      if (!belka.ok) throw new Error(belka.powod);
      blisko(w.statecznosc.zwichrzenieWytezenie, belka.wynik.MEdKNm / belka.wynik.MbRdKNm, `${nazwa}, zwichrzenie`, 1e-4);
      blisko(w.przekroje.zginanieY.wytezenie, belka.wynik.MEdKNm / belka.wynik.McRdKNm, `${nazwa}, zginanie`, 1e-9);
      blisko(w.przekroje.scinanieZ.wytezenie, belka.wynik.VEdKN / belka.wynik.VplRdKN, `${nazwa}, ścinanie`, 1e-9);
    }
  });

  it('dla każdego profilu, gatunku i losowych sześciu sił jest liczba, a większe siły nie dają mniejszego wytężenia', () => {
    const r = losowe(3);
    const profile = SERIE_BELEK.flatMap(przekrojeSerii);

    for (let i = 0; i < 150; i++) {
      const { nazwa } = r.z(profile);
      const L = r.miedzy(1, 15);
      const sila = (naj: number): number => r.z([0, 1, -1]) * r.miedzy(0, naj);
      const [N, Vy, Mz, T] = [sila(800), sila(60), sila(20), sila(3)];
      const sily = { ...rowne(sila(30), L), N: [N], Vy: [Vy], Mz: [Mz, -Vy], T: [T] };
      const reszta = { gatunek: r.z(['S235', 'S275', 'S355', 'S420', 'S460'] as const), ktoTrzyma: r.z([{ rodzaj: 'nikt' }, { rodzaj: 'plyta' }, { rodzaj: 'belki', gdzieM: [L / 3, L / 2] }] as const) };

      const najwieksze = (ile: number): number => {
        const w = policzPret(pret(nazwa, L, Object.fromEntries(Object.entries(sily).map(([k, v]) => [k, v.map((a) => a * ile)])), reszta));

        return Math.max(w.statecznosc.wytezenie, ...Object.values(w.przekroje).map((q) => q.wytezenie));
      };

      const [jeden, poltora] = [najwieksze(1), najwieksze(1.5)];

      expect(jeden, `${nazwa}, ${JSON.stringify(sily)}`).toBeGreaterThanOrEqual(0);
      expect(poltora, `${nazwa}, ${L}, ${JSON.stringify(sily)}`).toBeGreaterThanOrEqual(jeden * (1 - 1e-9));
    }
  });

  it('nawet siły sto razy za duże dają skończoną liczbę, a nie znak nieskończoności', () => {
    const r = losowe(11);
    const profile = SERIE_BELEK.flatMap(przekrojeSerii);

    for (let i = 0; i < 150; i++) {
      const { nazwa } = r.z(profile);
      const L = r.miedzy(0.5, 25);
      const sila = (naj: number): number => r.z([0, 1, -1]) * r.miedzy(0, naj);
      const sily = { ...rowne(sila(3000), L), N: [sila(80_000)], Vy: [sila(6000)], Mz: [sila(2000)], T: [sila(300)] };
      const { statecznosc: s, przekroje } = policzPret(pret(nazwa, L, sily, { gatunek: r.z(['S235', 'S460'] as const), konce: r.z([['widelki', 'widelki'], ['utwierdzony', 'wolny']] as const) }));

      for (const [co, ile] of Object.entries({ stateczność: s.wytezenie, spaczenie: s.spaczenie.wytezenie, ...Object.fromEntries(Object.entries(przekroje).map(([k, q]) => [k, q.wytezenie])) })) {
        expect(Number.isFinite(ile) && ile >= 0, `${nazwa}, ${co}: ${ile}, ${JSON.stringify(sily)}`).toBe(true);
      }
    }
  });
});

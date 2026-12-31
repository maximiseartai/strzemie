import { describe, expect, it } from 'vitest';

import { betonKlasy } from '../src/index.ts';
import { policzStope, type WynikStopy } from '../src/stopa/index.ts';
import { dobierzStrzemionaStartowe, poleStrzemionStartowych, silaRozszczepiajaca, type SlupNaStopie } from '../src/stopa/slup-na-stopie.ts';

import { losowe } from './pomoc.ts';
import { boki, zbrojenie } from './slup-pomoc.ts';
import { obliczeniowe, sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const [C, H, OTULINA] = [0.4, 0.5, 50];

const [F_CD, F_YD] = [25 / 1.4, 500 / 1.15];

const NA_SIATCE = OTULINA + 2 * 16;

const PROSTO = H * 1e3 - NA_SIATCE;

const F_BD = (2.25 * 0.7 * 0.3 * Math.cbrt(25 ** 2)) / 1.4;

const dane = (zmiany: Partial<Zadanie> = {}) => stopa({ L: 2.4, B: 2.4, h: H, slup: { ksztalt: 'prostokat', L: C * 1e3, B: C * 1e3 }, zestawy: [obliczeniowe(sily(1500))], ...zmiany });

const slupZPretami = (srednica: number, liczba = 2): SlupNaStopie => {
  const { beton, stal, parametry } = dane();

  return { wzdluzL: 'h', dane: { beton, stal, parametry, przekroj: { ksztalt: 'prostokat', b: C * 1e3, h: C * 1e3 }, zbrojenie: zbrojenie(boki(liczba, srednica), 35) } };
};

const zeSlupem = (srednica: number, zmiany: Partial<Zadanie> = {}, liczba = 2): WynikStopy => policzStope(dane({ ...zmiany, inne: { ...zmiany.inne, slupNaStopie: slupZPretami(srednica, liczba) } }));

const warunek = (w: WynikStopy, id: string) => {
  const sprawdzenie = w.sprawdzenia.find((s) => s.id === id);

  if (!sprawdzenie) {
    throw new Error(`Brakuje warunku ${id}.`);
  }

  return sprawdzenie;
};

describe('docisk słupa do stopy, 6.7', () => {
  it('przykład ECP, Eurocode 2 Worked Examples, 6.7: poduszka 300 × 250 mm zniesie 3825 kN, bo pole rozdziału jest 3 razy szersze', () => {
    const w = policzStope(stopa({
      L: 2.4, B: 2.4, h: 0.6, slup: { ksztalt: 'prostokat', L: 300, B: 250 }, zestawy: [obliczeniowe(sily(1200))],
      inne: { parametry: { ...dane().parametry, gammaC: 1.5 * (25 / 30) / 0.85 } },
    }));

    const { docisk } = w.polaczenie;

    expect(docisk?.fcd).toBeCloseTo(17, 9);
    expect(docisk?.Ac0).toBeCloseTo(0.075, 12);
    expect(docisk?.rozdzial).toBeCloseTo(3, 9);
    expect((docisk?.granica ?? 0) * 75_000 / 1e3).toBeCloseTo(3825, 6);
  });

  it('siła w środku: nacisk na całym słupie, a rozdział ogranicza wysokość stopy, 6.7(3) i rys. 6.29', () => {
    const { docisk } = policzStope(dane()).polaczenie;

    expect(docisk?.sigma).toBeCloseTo(1.5 / C ** 2, 9);
    expect(docisk?.granica).toBeCloseTo(F_CD * (1 + H / C), 9);
  });

  it('wąska stopa: pole rozdziału musi się w niej zmieścić', () => {
    expect(policzStope(dane({ L: 0.6 })).polaczenie.docisk?.granica).toBeCloseTo(F_CD * (0.6 / C), 9);
  });

  it('w wysokiej i szerokiej stopie rozdział kończy się na 3, bo F_Rdu nie przekracza 3 · f_cd · A_c0, (6.63)', () => {
    expect(policzStope(dane({ h: 1.2 })).polaczenie.docisk?.granica).toBeCloseTo(3 * F_CD, 9);
  });

  it('siła pozioma nad stopą dokłada moment na ramieniu do wierzchu stopy, a nie do spodu', () => {
    const [ramie, HL] = [0.6, 20];

    const { docisk } = policzStope(dane({ glebokosc: 1.5, poziomSil: H + ramie, zestawy: [obliczeniowe(sily(1500, { ML: 30, HL }))] })).polaczenie;

    expect(docisk?.mimosrod.L).toBeCloseTo((30 + HL * ramie) / 1500, 12);
  });

  it('mały moment przesuwa siłę, więc pole docisku maleje do c − 2e w obu kierunkach', () => {
    const { docisk } = policzStope(dane({ zestawy: [obliczeniowe(sily(1500, { ML: 45, MB: 30 }))] })).polaczenie;

    expect(docisk?.zPretami).toBe(false);
    expect(docisk?.sigma).toBeCloseTo(1.5 / ((C - 2 * 0.03) * (C - 2 * 0.02)), 9);
  });

  it('okrągły słup: pole to część wspólna dwóch kół', () => {
    const [D, e] = [0.4, 0.05];

    const { docisk } = policzStope(dane({ slup: { ksztalt: 'kolo', srednica: D * 1e3 }, zestawy: [obliczeniowe(sily(1000, { ML: 50 }))] })).polaczenie;

    const PASM = 20_000;

    const wspolne = Array.from({ length: PASM }, (_, i) => -D / 2 + ((i + 0.5) * D) / PASM).reduce((s, x) => {
      const cieciwa = (srodek: number): number => 2 * Math.sqrt(Math.max(0, (D / 2) ** 2 - (x - srodek) ** 2));

      return s + (Math.min(cieciwa(0), cieciwa(2 * e)) * D) / PASM;
    }, 0);

    expect(docisk?.Ac0).toBeCloseTo(wspolne, 6);
  });

  it('pod ścianą nacisk rozchodzi się tylko w poprzek ławy', () => {
    const grubosc = 0.25;

    const { docisk } = policzStope(dane({ rodzaj: 'lawa', L: 1, B: 1.2, h: 0.4, slup: { ksztalt: 'prostokat', L: 1000, B: grubosc * 1e3 }, zestawy: [obliczeniowe(sily(300))] })).polaczenie;

    expect(docisk?.granica).toBeCloseTo(F_CD * Math.sqrt(1 + 0.4 / grubosc), 9);
  });

  it('duża siła bez momentu: beton niesie to, czego nie uniosą pręty', () => {
    const { docisk, styk } = zeSlupem(20, { zestawy: [obliczeniowe(sily(3000))] }).polaczenie;

    const As = 4 * ((Math.PI * 20 ** 2) / 4);

    const trzeba = (3e6 - As * styk.sciskanie) / (C ** 2 * 1e6 - As);

    expect(docisk?.zPretami).toBe(true);
    expect(docisk?.sigma).toBeGreaterThanOrEqual(trzeba);
    expect(docisk?.sigma).toBeLessThan(trzeba + 0.011);
    expect(docisk?.F).toBeCloseTo((docisk?.sigma ?? 0) * C ** 2 * 1e3, 6);
  });

  it('duży moment: równowaga pasm betonu i prętów daje przy tym nacisku dokładnie ten moment, a docisk stoi pod wypadkową samego betonu, 6.1 i rys. 3.3', () => {
    const [N, M, SREDNICA] = [500e3, 120e6, 20];

    const { docisk, styk } = zeSlupem(SREDNICA, { zestawy: [obliczeniowe(sily(N / 1e3, { ML: M / 1e6 }))] }).polaczenie;

    const [bok, As, doPretow] = [C * 1e3, 2 * ((Math.PI * SREDNICA ** 2) / 4), 35 + 8 + SREDNICA / 2];

    const sigma = docisk?.sigma ?? 0;

    const wBetonie = (eps: number): number => (eps <= 0 ? 0 : sigma * (1 - (1 - Math.min(1, eps / 0.002)) ** 2));

    const PASM = 4000;

    const przekroj = (x: number) => {
      const eps = (y: number): number => (0.0035 * (x - y)) / x;

      const beton = Array.from({ length: PASM }, (_, i) => ((i + 0.5) * bok) / PASM).map((y) => ({ y, F: (wBetonie(eps(y)) * bok * bok) / PASM }));

      const prety = [doPretow, bok - doPretow].map((y) => ({ y, F: As * (Math.max(-F_YD, Math.min(styk.sciskanie, 200_000 * eps(y))) - wBetonie(eps(y))) }));

      const suma = (naWloknach: readonly { readonly y: number; readonly F: number }[]) => naWloknach.reduce((s, { y, F }) => ({ N: s.N + F, M: s.M + F * (bok / 2 - y) }), { N: 0, M: 0 });

      const samBeton = suma(beton);

      return { ...suma([...beton, ...prety]), e: samBeton.M / samBeton.N };
    };

    let [plytko, gleboko] = [10, 2 * bok];

    for (let i = 0; i < 60; i++) {
      const srodek = (plytko + gleboko) / 2;

      if (przekroj(srodek).N < N) plytko = srodek;
      else gleboko = srodek;
    }

    expect(docisk?.zPretami).toBe(true);
    expect(przekroj(gleboko).M / M).toBeCloseTo(1, 2);
    expect((docisk?.mimosrod.L ?? 0) * 1e3).toBeCloseTo(przekroj(gleboko).e, 0);
  });

  it('gdy słup sam nie unosi siły, beton pracuje do granicy', () => {
    const { docisk, styk } = zeSlupem(20, { zestawy: [obliczeniowe(sily(9000))] }).polaczenie;

    expect(docisk?.sigma).toBeCloseTo(F_CD, 9);
    expect(styk.samSlup).toBeGreaterThan(1);
  });

  it('mocny słup na słabym betonie w wąskiej stopie: docisk nie przechodzi', () => {
    const slup = slupZPretami(20);

    const w = policzStope(dane({ L: 0.45, B: 0.45, zestawy: [obliczeniowe(sily(5000))], inne: { slupNaStopie: { ...slup, dane: { ...slup.dane, beton: betonKlasy('C50/60') } } } }));

    expect(warunek(w, 'dociskSlupa').wytezenie).toBeCloseTo((5 / C ** 2) / (F_CD * (0.45 / C)), 9);
    expect(warunek(w, 'dociskSlupa').status).toBe('przekroczone');
  });
});

describe('rozszczepienie, 6.7(4)', () => {
  it('przykład ECP, 6.7: siła 437,5 kN i 1118 mm² stali', () => {
    const { T, czesciowe } = silaRozszczepiajaca({ F: 3500, a: 0.25, b: 0.5, h: 0.6 });

    expect(czesciowe).toBe(true);
    expect(T).toBeCloseTo(437.5, 9);
    expect((T * 1e3) / 391.3).toBeCloseTo(1118, 0);
  });

  it('gdy stopa jest szersza niż wysoka, działa wzór (6.59), 6.5.3(3)', () => {
    expect(silaRozszczepiajaca({ F: 1000, a: 0.2, b: 2, h: 0.5 }).T).toBeCloseTo(250 * (1 - 0.7 * 0.4), 9);
  });

  it('do zwykłej wytrzymałości betonu i do 5 MPa pod stopą dodatkowych strzemion nie trzeba, 9.8.4(1)', () => {
    const slup = slupZPretami(16);

    const [bez, z] = [0.99, 1.01].map((czesc) => policzStope(dane({
      zestawy: [obliczeniowe(sily(czesc * F_CD * C ** 2 * 1e3))], inne: { slupNaStopie: { ...slup, dane: { ...slup.dane, beton: betonKlasy('C50/60') } } },
    })).polaczenie.rozszczepienie);

    expect(bez?.As).toBe(0);
    expect(z?.As).toBeCloseTo((250 * 1.01 * F_CD * C ** 2 * 1e3 * (1 - (0.7 * C) / H)) / F_YD, 6);
  });

  it('nacisk gruntu ponad 5 MPa też wymaga strzemion, chociaż słup naciska słabo, 9.8.4(1)', () => {
    const [mniej, wiecej] = [4.8, 5.2].map((q) => policzStope(dane({ L: 0.6, B: 0.6, zestawy: [obliczeniowe(sily(q * 0.6 ** 2 * 1e3))], inne: { ciezar: 0 } })).polaczenie.rozszczepienie);

    expect(mniej?.sigma).toBeLessThan(F_CD);
    expect(mniej?.As).toBe(0);
    expect(wiecej?.sigma).toBeLessThan(F_CD);
    expect(wiecej?.As).toBeGreaterThan(0);
  });

  it('strzemion jest tyle, żeby niosły całą siłę, najmniej dwa, a gdy się nie mieszczą, warunek nie przechodzi', () => {
    expect(dobierzStrzemionaStartowe({ As: 0, naProsto: 400 })).toMatchObject({ liczba: 2, srednica: 8 });

    for (const As of [50, 300, 700]) {
      expect(poleStrzemionStartowych(dobierzStrzemionaStartowe({ As, naProsto: 400 }))).toBeGreaterThanOrEqual(As);
    }

    expect(poleStrzemionStartowych(dobierzStrzemionaStartowe({ As: 5000, naProsto: 400 }))).toBeLessThan(5000);
  });
});

describe('przejście sił przez styk', () => {
  it('przy ściskaniu zagięcie nie pomaga, więc pręt oddaje tyle, na ile starcza prostego odcinka, 8.4.1(3)', () => {
    const { styk } = zeSlupem(25).polaczenie;

    const podstawowa = (25 / 4) * (F_YD / F_BD);

    const naPrecie = (F_YD * PROSTO) / podstawowa;

    const As = 4 * ((Math.PI * 25 ** 2) / 4);

    expect(styk.sciskanie).toBeCloseTo(naPrecie, 6);
    expect(styk.NRd).toBeCloseTo((F_CD * (C ** 2 * 1e6 - As) + naPrecie * As) / 1e3, 3);
    expect(styk.wytezenie).toBeCloseTo(1500 / styk.NRd, 9);
  });

  it('cienkie pręty w wysokiej stopie pracują w pełni', () => {
    const { styk } = zeSlupem(12, { h: 0.9 }).polaczenie;

    expect(styk.sciskanie).toBeCloseTo(F_YD, 6);
  });

  it('słaby i wąski beton stopy ogranicza styk do wytrzymałości na docisk', () => {
    const slup = slupZPretami(16);

    const slupNaStopie = { ...slup, dane: { ...slup.dane, beton: betonKlasy('C50/60') } };

    const beton = (bok: number) => policzStope(dane({ L: bok, B: bok, inne: { slupNaStopie } })).polaczenie.styk.fcd;

    expect(beton(0.4)).toBeCloseTo(F_CD, 9);
    expect(beton(0.6)).toBeCloseTo(F_CD * 1.5, 9);
    expect(beton(2.4)).toBeCloseTo(50 / 1.4, 9);
  });

  it('gdy słup tylko ciągnie, całą siłę niosą pręty', () => {
    const w = zeSlupem(16, { zestawy: [obliczeniowe(sily(-120))] });

    const As = 4 * ((Math.PI * 16 ** 2) / 4);

    expect(warunek(w, 'dociskSlupa').status).toBe('nieDotyczy');
    expect(warunek(w, 'stykSlupa').granica).toBeCloseTo((As * F_YD) / 1e3, 6);
    expect(w.polaczenie.zakotwienie.sigma).toBeCloseTo(120e3 / As, 6);
  });
});

describe('zakotwienie i zakład', () => {
  it('zakład przyjęty na pełny pręt: 1,5 podstawowej długości, bo wszystkie pręty łączą się w jednym miejscu, 8.7.3(1)', () => {
    const { zaklad } = zeSlupem(20).polaczenie;

    const pelny = (1.5 * (20 / 4) * F_YD) / F_BD;

    expect(zaklad.jest).toBe(Math.ceil(pelny / 10) * 10);
    expect(zaklad.potrzeba).toBeLessThanOrEqual(zaklad.jest);
  });

  it('pręt rozciągany musi mieć w stopie długość na swoje naprężenie, 8.4.4(1)', () => {
    const { zakotwienie } = zeSlupem(20, { zestawy: [obliczeniowe(sily(-300))] }).polaczenie;

    const sigma = 300e3 / (4 * ((Math.PI * 20 ** 2) / 4));

    expect(zakotwienie.rozciagany).toBe(true);
    expect(zakotwienie.potrzeba).toBeCloseTo((20 / 4) * (sigma / F_BD), 6);
    expect(zakotwienie.jest).toBeGreaterThanOrEqual((20 / 4) * (F_YD / F_BD));
  });
});

describe('każda stopa, którą program przyjmuje, ma liczbę dla każdego warunku połączenia', () => {
  const WARUNKI = ['dociskSlupa', 'rozszczepienieStopy', 'stykSlupa', 'zakotwienieSlupa', 'zakladSlupa'];

  it('300 losowych stóp i ław, z prętami słupa i bez', () => {
    const r = losowe(20_261_231);

    for (let nr = 0; nr < 300; nr++) {
      const lawa = r.los() < 0.2;

      const kolo = !lawa && r.los() < 0.3;

      const [a, b] = [r.miedzy(200, 600), r.miedzy(200, 600)];

      const slup = kolo ? { ksztalt: 'kolo', srednica: a } as const : { ksztalt: 'prostokat', L: lawa ? 1000 : a, B: b } as const;

      const momenty = { ML: lawa ? 0 : r.miedzy(-120, 120), MB: r.miedzy(-120, 120), HL: lawa ? 0 : r.miedzy(-40, 40), HB: r.miedzy(-40, 40) };

      const w = policzStope(stopa({
        ...(lawa && { rodzaj: 'lawa' }), L: lawa ? 1 : r.miedzy(1, 4), B: r.miedzy(1, 4), h: r.miedzy(0.3, 1), slup,
        zestawy: [r.los() < 0.5 ? zestaw(sily(r.miedzy(-100, 3000), momenty), sily(r.miedzy(0, 800))) : obliczeniowe(sily(r.miedzy(-100, 4000), momenty))],
      }));

      for (const id of WARUNKI) {
        const s = warunek(w, id);

        const liczba = s.status === 'nieDotyczy' ? 0 : s.wytezenie;

        expect(Number.isNaN(liczba), `stopa ${nr}, ${id}`).toBe(false);
        expect(liczba, `stopa ${nr}, ${id}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

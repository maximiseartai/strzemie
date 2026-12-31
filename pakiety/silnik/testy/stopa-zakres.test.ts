import { describe, expect, it } from 'vitest';

import { czegoNieSprawdza } from '../src/index.ts';
import { OPCJE_STOPY, krokiStopy, policzStope, PRZEMARZANIE_W_MIEJSCOWOSCIACH, zKsztaltStopy, type DaneStopy } from '../src/stopa/index.ts';

import { losowe } from './pomoc.ts';
import { obliczeniowe, sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const SLUP = { ksztalt: 'prostokat', L: 350, B: 350 } as const;

const PIASEK = { rodzaj: 'parametry', ciezar: 17.5, fi: 30, c: 0 } as const;

const zadanie = (zmiany: Partial<Zadanie> = {}): DaneStopy => stopa({ L: 2, B: 2, h: 0.5, slup: SLUP, glebokosc: 1.4, zasypka: 17.5, grunt: PIASEK, zestawy: [zestaw(sily(400), sily(300))], ...zmiany });

const Rd = (dane: DaneStopy): number => policzStope(dane).grunt.zOdplywem!.Rd;

const trescUwag = (dane: DaneStopy): string => policzStope(dane).uwagi.map(({ tresc }) => tresc).join(' ');

const zQ = ({ kombinacje }: ReturnType<typeof policzStope>) => kombinacje.find(({ mnozniki }) => mnozniki?.G === 1.35 && mnozniki.Q === 1.5)!;

describe('słabsza warstwa', () => {
  it('ława 1,8 m na piasku nad gliną: fundament zastępczy z ćwiczeń, R_d = 385 kN/m, a bryła gruntu waży na całej szerokości', () => {
    const { grunt, sprawdzenia, uwagi, nieObejmuje } = policzStope(stopa({
      rodzaj: 'lawa', L: 1, B: 1.8, h: 0.4, slup: { ksztalt: 'prostokat', L: 1000, B: 400 }, glebokosc: 1,
      grunt: { rodzaj: 'parametry', ciezar: 19.8, ciezarPod: 10.2, fi: 33, c: 0, slabsza: { strop: 1.7, ciezar: 15.64, fi: 14, c: 15 } },
      zestawy: [zestaw(sily(176.24, { MB: 0.539 }), sily(67.5, { MB: 5.775 }))], inne: { ciezar: 1e-9 },
    }));

    expect(grunt.slabsza!.zastepczy.rzut.B).toBeCloseTo(1.8 + 0.7 / 3, 6);
    expect(grunt.slabsza!.Vd).toBeCloseTo(1.35 * 176.24 + 1.5 * 67.5 + 1.35 * (1.8 + 0.7 / 3) * 0.7 * 10.2, 6);
    expect(Math.abs(grunt.slabsza!.Rd / 385 - 1)).toBeLessThan(0.01);
    expect(sprawdzenia.find(({ id }) => id === 'nosnoscWarstwy-2')!.wytezenie).toBeGreaterThan(2.5 * grunt.zOdplywem!.wytezenie);
    expect(uwagi.map(({ pole }) => pole)).not.toContain('grunt.slabsza');
    expect(czegoNieSprawdza(nieObejmuje)).toBe('Program nie sprawdza osiadania ani połączenia ze słupem.');
  });

  it('taki sam grunt niżej daje co najmniej ten sam opór co pod stopą', () => {
    const { grunt } = policzStope(zadanie({ grunt: { ...PIASEK, slabsza: { strop: 2, ciezar: 17.5, fi: 30, c: 0 } } }));

    expect(grunt.slabsza!.Rd).toBeGreaterThan(grunt.zOdplywem!.Rd);
  });

  it('warstwa, która zaczyna się w spodzie stopy, to grunt pod stopą', () => {
    const slabszy = { ciezar: 18, fi: 20, c: 5 };
    const { grunt } = policzStope(zadanie({ grunt: { ...PIASEK, slabsza: { strop: 1.2, ...slabszy } } }));

    expect(grunt.warstwy).toHaveLength(0);
    expect(grunt.zOdplywem!.Rd).toBeCloseTo(Rd(zadanie({ grunt: { ...PIASEK, ...slabszy, ciezar: (17.5 * 1.2 + 18 * 0.2) / 1.4, ciezarPod: 18 } })), 6);
  });

  it('woda, ława i brak odpływu wchodzą do słabszej warstwy', () => {
    const slabsza = { strop: 2.4, ciezar: 19, fi: 12, c: 10 };
    const sucho = policzStope(zadanie({ grunt: { ...PIASEK, slabsza } })).grunt.slabsza!;
    const mokro = policzStope(zadanie({ grunt: { ...PIASEK, woda: 1.6, slabsza } })).grunt.slabsza!;
    const szybko = policzStope(zadanie({ grunt: { ...PIASEK, slabsza: { ...slabsza, cu: 25 } } })).grunt.slabsza!;

    expect(mokro.Rd).toBeLessThan(sucho.Rd);
    expect(szybko.warunki).toBe('bezOdplywu');
    expect(szybko.wytezenie).toBeGreaterThan(sucho.wytezenie);
  });
});

describe('obciążenie terenu', () => {
  it('podnosi opór tylko stałe i z obu stron', () => {
    const bez = Rd(zadanie());

    expect(Rd(zadanie({ naziom: 20, naziomZObuStron: true }))).toBeGreaterThan(1.3 * bez);
    expect(Rd(zadanie({ naziom: 20 }))).toBeCloseTo(bez, 6);
    expect(Rd(zadanie({ naziomZmienny: 20, naziomZObuStron: true }))).toBeCloseTo(bez, 6);
  });

  it('stary zapis nazywa zmianę wyniku i podaje obie liczby', () => {
    const dane = zadanie({ naziom: 20 });
    const [dawniej, dzis] = [zadanie({ naziom: 20, naziomZObuStron: true }), dane].map((d) => String(Math.round(Rd(d))));

    expect(trescUwag(dane)).toContain(`${dawniej} zamiast ${dzis} kN`);
    expect(trescUwag(zadanie({ naziom: 20, naziomZObuStron: true }))).not.toContain('zamiast');
  });

  it('zmienne waży na stopie z własnym współczynnikiem, a nie trzyma jej przed przesuwem i obrotem', () => {
    const zSila = { zestawy: [zestaw(sily(400, { HB: 20 }), sily(0, { HB: 40, MB: 60 }))], grunt: { ...PIASEK, tarcie: 20 } };
    const [bez, ze] = [zadanie(zSila), zadanie({ ...zSila, naziomZmienny: 10 })].map(policzStope);
    const poleObokSlupa = 4 - 0.35 ** 2;

    expect(zQ(ze!).obliczeniowe.calkowite.V - zQ(bez!).obliczeniowe.calkowite.V).toBeCloseTo(1.5 * 10 * poleObokSlupa, 9);
    expect(ze!.grunt.przesuw!.Rd).toBeCloseTo(bez!.grunt.przesuw!.Rd, 9);
    expect(ze!.grunt.obrot.wytezenie).toBeCloseTo(bez!.grunt.obrot.wytezenie, 9);
  });

  it('zmienne na posadzce nie zgina stopy, bo schodzi wprost w grunt', () => {
    const dane = { zestawy: [obliczeniowe(sily(700))] };

    expect(policzStope(zadanie({ ...dane, naziomZmienny: 15 })).zginanie.B!.M).toBeCloseTo(policzStope(zadanie(dane)).zginanie.B!.M, 6);
  });
});

describe('przemarzanie', () => {
  it.each([[0.8, 'Poznań', false], [0.8, 'Suwałki', true], [1.2, 'Białystok', false], [1.1, 'Białystok', true]] as const)('spód na %d m, %s: ostrzeżenie %s', (glebokosc, miejscowosc, ostrzega) => {
    const przemarzanie = { glebokosc: PRZEMARZANIE_W_MIEJSCOWOSCIACH.miejscowosci[miejscowosc], miejscowosc };

    expect(policzStope(zadanie({ glebokosc, przemarzanie })).uwagi.some(({ pole }) => pole === 'stopa.glebokosc')).toBe(ostrzega);
  });

  it('bez miejscowości milczy dopiero od najgłębszej strefy', () => {
    expect([0.7, 1, 1.39, 1.4].map((glebokosc) => policzStope(zadanie({ glebokosc })).uwagi.find(({ pole }) => pole === 'stopa.glebokosc')?.poziom)).toEqual(['ostrzezenie', 'informacja', 'informacja', undefined]);
  });
});

const daleko = (rdzenZeZmiennymi: boolean): DaneStopy => zadanie({ L: 2.4, B: 2.4, zestawy: [zestaw(sily(400), sily(100, { MB: 340 }))], grunt: { ...PIASEK, fi: 38 }, opcje: { rdzenZeZmiennymi } });

const przekroczone = (d: DaneStopy): string[] => policzStope(d).sprawdzenia.flatMap(({ id, status }) => (status === 'przekroczone' ? [id] : []));

describe('mimośród od stałych i zmiennych', () => {
  it('do 1/3 przechodzi z nazwaną zasadą z zajęć, a po jej włączeniu nie przechodzi', () => {
    expect(OPCJE_STOPY.rdzenZeZmiennymi).toBe(false);
    expect(przekroczone(daleko(false))).not.toContain('odrywanieStopy');
    expect(trescUwag(daleko(false))).toContain('przy granicy 1/6');
    expect(przekroczone(daleko(true))).toContain('rdzenZeZmiennymi');
    expect(trescUwag(daleko(true))).not.toContain('przy granicy 1/6');
  });
});

describe('program mówi, czego nie sprawdził', () => {
  it('każda uwaga i każde ograniczenie nośności stoją w rozdziałach obliczeń', () => {
    const r = losowe(31);

    for (let nr = 0; nr < 60; nr++) {
      const grunt = r.z([
        { rodzaj: 'opor', q: 250, wartosc: 'obliczeniowy' },
        { ...PIASEK, c: r.z([0, 12]), ...r.z([{}, { woda: 1 }, { cu: 60 }, { slabsza: { strop: 2.5, ciezar: 19, fi: 12, c: 10 } }]) },
      ] as const);

      const dane = zadanie({
        grunt, glebokosc: r.miedzy(0.5, 1.6), naziom: r.z([0, 10]), naziomZmienny: r.z([0, 5]), zestawy: [zestaw(sily(300, { HB: r.z([0, 20]) }), sily(100, { MB: r.miedzy(0, 160) }))],
      });

      const wynik = policzStope(dane);
      const napisane = krokiStopy(dane, wynik).map(({ uwaga }) => uwaga ?? '').join(' ');

      expect(wynik.uwagi.filter(({ tresc }) => !napisane.includes(tresc)), `stopa ${nr}`).toEqual([]);
      expect(wynik.sprawdzenia.filter(({ id }) => id.startsWith('nosnosc')).flatMap(({ nieObejmuje }) => nieObejmuje).filter(({ tresc }) => !napisane.includes(tresc)), `stopa ${nr}`).toEqual([]);
      expect(napisane).toContain('Wody pod ciśnieniem');
    }
  });

  it('stary zapis bez nowych pól czyta się bez zmian', () => {
    const { rodzaj, stopnie, slup, przesuniecie, glebokosc, zasypka, zbrojenie } = zadanie().stopa;
    const dawny = { rodzaj, stopnie, slup, przesuniecie, glebokosc, zasypka, zbrojenie, naziom: 6 };

    expect(zKsztaltStopy.parse(dawny)).toEqual(dawny);
  });
});

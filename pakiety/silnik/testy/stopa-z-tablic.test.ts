import { describe, expect, it } from 'vitest';

import { GRUNTY, krokiStopy, maTablice, nazwaStanu, odczytajZTablic, parametryZTablic, policzStope, PRZEMARZANIE_W_MIEJSCOWOSCIACH, RODZAJE_GRUNTU, type DaneStopy, type WarstwaGruntu } from '../src/stopa/index.ts';

import { sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const G = 9.81;

const zTabeli = (rodzaj: WarstwaGruntu['rodzaj'], strop: number, stan: number, zmiany: Partial<WarstwaGruntu> = {}): WarstwaGruntu => odczytajZTablic({ rodzaj, strop, stan, ciezar: 1, fi: 1, c: 0, ...zmiany });

const zadanie = (warstwy: readonly WarstwaGruntu[], zmiany: Partial<Zadanie> = {}): DaneStopy => stopa({
  L: 2.2, B: 1.8, h: 0.5, slup: { ksztalt: 'prostokat', L: 350, B: 350 }, glebokosc: 1.2, zasypka: 17, zestawy: [zestaw(sily(500), sily(200))], grunt: { rodzaj: 'profil', warstwy: [...warstwy] }, ...zmiany,
});

const uwagi = (dane: DaneStopy, pole: string) => policzStope(dane).uwagi.filter((uwaga) => uwaga.pole === pole);

describe('parametry z PN-81/B-03020', () => {
  it.each([
    ['A', 25, 12, 50, 20], ['B', 22, 8, 40, 15], ['C', 18, 6, 30, 5], ['D', 13, 3, 60, 25],
  ] as const)('grupa %s: końce prostych φ i krzywych c są takie jak na wykresach', (konsolidacja, fiOd, fiDo, cOd, cDo) => {
    const odczyt = (stan: number) => parametryZTablic({ rodzaj: 'glina', stan, konsolidacja })!;

    expect(odczyt(0)).toMatchObject({ fi: fiOd, c: cOd });
    expect(odczyt(0.75)).toMatchObject({ fi: fiDo, c: cDo });
    expect(odczyt(0.375).fi).toBeCloseTo((fiOd + fiDo) / 2, 1);
    expect(odczyt(-0.2)).toMatchObject({ fi: fiOd, c: cOd });
  });

  it('ciężar i ciężar pod wodą wynikają z gęstości, wilgotności i gęstości ziaren', () => {
    const glina = parametryZTablic({ rodzaj: 'glinaPiaszczysta', stan: 0.15 })!;
    const piasek = parametryZTablic({ rodzaj: 'piasekSredni', stan: 0.5, wilgotnosc: 'maloWilgotny' })!;

    expect(glina.ciezar).toBeCloseTo(2.2 * G, 1);
    expect(glina.ciezarPodWoda).toBeCloseTo((2.2 / 1.12 / 2.67) * (2.67 - 1) * G, 1);
    expect(piasek.ciezar).toBeCloseTo(1.7 * G, 1);
    expect(piasek.ciezarPodWoda).toBeCloseTo((2 / 1.22 / 2.65) * (2.65 - 1) * G, 1);
  });

  it('im gęstszy albo twardszy grunt, tym większe wszystkie parametry, i nic nie skacze', () => {
    for (const rodzaj of RODZAJE_GRUNTU.filter(maTablice)) {
      const { spoisty } = GRUNTY[rodzaj];
      const stany = Array.from({ length: 30 }, (_, i) => (spoisty ? 0.75 - i * 0.025 : 0.2 + i * 0.027));
      const odczyty = stany.map((stan) => parametryZTablic({ rodzaj, stan })!);

      for (const [i, teraz] of odczyty.entries()) {
        const poprzedni = odczyty[i - 1];

        expect(teraz.M, rodzaj).toBeGreaterThanOrEqual(teraz.M0);

        if (poprzedni === undefined) continue;

        for (const klucz of ['fi', 'c', 'M0', 'ciezar'] as const) expect(teraz[klucz], `${rodzaj}, ${klucz}, ${stany[i]}`).toBeGreaterThanOrEqual(poprzedni[klucz]);

        expect(teraz.M0 / poprzedni.M0, rodzaj).toBeLessThan(1.12);
      }
    }
  });

  it('poza wykresami nie zgaduje, a nasypu i torfu nie ma w tablicach', () => {
    expect(parametryZTablic({ rodzaj: 'piasekSredni', stan: 0.1 })).toBeNull();
    expect(parametryZTablic({ rodzaj: 'glina', stan: 0.8 })).toBeNull();
    expect(parametryZTablic({ rodzaj: 'nasyp', stan: 0.5 })).toBeNull();
    expect(uwagi(zadanie([zTabeli('piasekSredni', 0, 0.5), zTabeli('glina', 3, 0.9, { fi: 5, c: 3, ciezar: 18 })]), 'grunt.stan').map(({ poziom }) => poziom)).toEqual(['ostrzezenie', 'informacja']);
  });

  it('stany mają nazwy z normy, a granice należą do słabszego', () => {
    expect([0.68, 0.67, 0.33].map((stan) => nazwaStanu({ rodzaj: 'piasekGruby', stan }))).toEqual(['zagęszczony', 'średnio zagęszczony', 'luźny']);
    expect([0, 0.25, 0.26, 0.51].map((stan) => nazwaStanu({ rodzaj: 'il', stan }))).toEqual(['półzwarty', 'twardoplastyczny', 'plastyczny', 'miękkoplastyczny']);
  });

  it('kroki stoją tylko przy warstwach z tablic i mówią, że to korelacja', () => {
    const wlasna = { ...zTabeli('glina', 2.5, 0.3), fi: 17 };
    const dane = zadanie([zTabeli('piasekSredni', 0, 0.5), wlasna]);
    const { czesci } = krokiStopy(dane, policzStope(dane)).find(({ id }) => id === 'dane')!;

    expect(czesci.map(({ nazwa }) => nazwa.split(',')[0])).toEqual(['Materiały', 'Piasek średni od 0 m', 'Głębokość posadowienia', 'Wysokość i sztywność', 'Ciężar stopy i gruntu']);
    expect(uwagi(dane, 'grunt.stan')[0]!.tresc).toContain('wykresów PN-81');
    expect(uwagi(zadanie([wlasna].map((w) => ({ ...w, strop: 0 }))), 'grunt.stan')).toEqual([]);
  });
});

const SUWALKI = { glebokosc: PRZEMARZANIE_W_MIEJSCOWOSCIACH.miejscowosci.Suwałki, miejscowosc: 'Suwałki' };

const przemarzaPod = (rodzaj: WarstwaGruntu['rodzaj'], stan: number) => uwagi(zadanie([zTabeli(rodzaj, 0, stan)], { przemarzanie: SUWALKI }), 'stopa.glebokosc')[0]!.poziom;

describe('głębokość i sztywność', () => {
  it('przemarzanie ostrzega tylko nad gruntem, który lód podnosi', () => {
    expect(przemarzaPod('glina', 0.2)).toBe('ostrzezenie');
    expect(przemarzaPod('piasekPylasty', 0.5)).toBe('ostrzezenie');
    expect(przemarzaPod('piasekSredni', 0.5)).toBe('informacja');
  });

  it('stopa na nasypie albo torfie dostaje ostrzeżenie, a wykop pod wodą uwagę', () => {
    const nasyp: WarstwaGruntu = { rodzaj: 'nasyp', strop: 0, ciezar: 17, fi: 25, c: 0 };

    expect(uwagi(zadanie([nasyp]), 'grunt.warstwy')[0]!.tresc).toContain('nasyp');
    expect(uwagi(zadanie([nasyp, zTabeli('piasekSredni', 1, 0.5)]), 'grunt.warstwy')).toEqual([]);

    const zWoda = zadanie([], { grunt: { rodzaj: 'profil', woda: 0.8, warstwy: [zTabeli('piasekSredni', 0, 0.5)] } });

    expect(uwagi(zWoda, 'stopa.glebokosc').some(({ tresc }) => tresc.includes('odwodnić'))).toBe(true);
  });

  it('sztywność liczy się z modułu odkształcenia, E₀ = δ · M₀', () => {
    const dane = zadanie([zTabeli('piasekSredni', 0, 0.5)]);
    const { kroki } = krokiStopy(dane, policzStope(dane)).find(({ id }) => id === 'dane')!.czesci.find(({ nazwa }) => nazwa === 'Wysokość i sztywność')!;

    expect(kroki.find(({ symbol }) => symbol === 'K')!.wynik).toBeCloseTo(((10 * 0.83 * 96.5) / dane.beton.Ecm) * (2.2 / 0.5) ** 3, 6);
    expect(kroki[1]!.wynik).toBeCloseTo(0.5 / 2.2, 9);
  });
});

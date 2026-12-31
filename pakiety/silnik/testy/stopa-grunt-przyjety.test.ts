import { describe, expect, it } from 'vitest';

import { dobierzStope, krokiStopy, policzStope, rozkladPodSztywna, type DaneStopy, type Grunt, type WarstwaGruntu } from '../src/stopa/index.ts';
import { odczytajZTablic, parametryZTablic } from '../src/stopa/z-tablic.ts';
import { wymagane } from '../src/wymagane.ts';

import { losowe } from './pomoc.ts';
import { sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const SLUP = { ksztalt: 'prostokat', L: 350, B: 350 } as const;

const GAMMA_RV = 1.4;

const opor = (q: number): Grunt => ({ rodzaj: 'opor', q, wartosc: 'obliczeniowy' });

const zadanie = (grunt: Grunt, zmiany: Partial<Zadanie> = {}): DaneStopy => stopa({ L: 2, B: 2, h: 0.5, slup: SLUP, glebokosc: 1.2, zasypka: 18, grunt, zestawy: [zestaw(sily(600), sily(200))], ...zmiany });

const osiadanie = (dane: DaneStopy) => wymagane(policzStope(dane).osiadanie, 'osiadanie');

const przyjety = (dane: DaneStopy) => wymagane(osiadanie(dane).przyjete[0], 'przyjęty grunt').grunt;

const warunek = (dane: DaneStopy) => wymagane(policzStope(dane).sprawdzenia.find(({ id }) => id === 'osiadanieStopy'), 'warunek osiadania');

const uwagi = (dane: DaneStopy): string => policzStope(dane).uwagi.map(({ tresc }) => tresc).join(' ');

interface Bryla {
  readonly L: number;
  readonly B: number;
  readonly D: number;
}

function oporZZalacznikaD({ fi, c, ciezar }: Pick<WarstwaGruntu, 'fi' | 'c' | 'ciezar'>, { L, B, D }: Bryla): number {
  const kat = (fi * Math.PI) / 180;
  const Nq = Math.exp(Math.PI * Math.tan(kat)) * Math.tan(Math.PI / 4 + kat / 2) ** 2;
  const sq = 1 + (B / L) * Math.sin(kat);
  const spojnosc = c * ((Nq - 1) / Math.tan(kat)) * ((sq * Nq - 1) / (Nq - 1));

  return spojnosc + ciezar * D * Nq * sq + 0.5 * ciezar * B * 2 * (Nq - 1) * Math.tan(kat) * (1 - (0.3 * B) / L);
}

const SPOISTE = ['pyl', 'glinaPiaszczysta', 'glina', 'glinaPylastaZwiezla', 'piasekGliniasty'] as const;

const SYPKIE = ['zwir', 'piasekGruby', 'piasekSredni', 'piasekDrobny', 'piasekPylasty'] as const;

function losowyGrunt(r: ReturnType<typeof losowe>): WarstwaGruntu {
  const podstawa = { strop: 0, ciezar: 18, fi: 20, c: 0 };

  return odczytajZTablic(r.z([
    { ...podstawa, rodzaj: r.z(SPOISTE), konsolidacja: r.z(['A', 'B', 'C'] as const), stan: r.miedzy(0, 0.75) },
    { ...podstawa, rodzaj: r.z(['ilPiaszczysty', 'il', 'ilPylasty'] as const), konsolidacja: 'D' as const, stan: r.miedzy(0, 0.75) },
    { ...podstawa, rodzaj: r.z(SYPKIE), wilgotnosc: r.z(['maloWilgotny', 'wilgotny', 'mokry'] as const), stan: r.miedzy(0.2, 1) },
  ]));
}

describe('osiadanie bez podanych warstw', () => {
  it('nie jest mniejsze niż w żadnym gruncie z tablic PN-81, z którego ten opór mógł pochodzić, a stan odczytany co 0,01 zmienia je o mniej niż 4%', () => {
    const r = losowe(77);

    for (let nr = 0; nr < 400; nr++) {
      const warstwa = losowyGrunt(r);
      const bryla = { L: r.miedzy(1, 4), B: r.miedzy(1, 4), D: r.miedzy(0.6, 2.5) };
      const [L, B] = [Math.max(bryla.L, bryla.B), Math.min(bryla.L, bryla.B)];
      const q = oporZZalacznikaD(warstwa, { L, B, D: bryla.D }) / GAMMA_RV;
      const V = r.miedzy(0.3, 0.9) * q * L * B;
      const zmiany = { L: bryla.L, B: bryla.B, glebokosc: bryla.D, zestawy: [zestaw(sily(V))], opcje: { odprezenie: r.z(['sztywne', 'wiotkie', 'pominiete'] as const) } };
      const naprawde = osiadanie(zadanie({ rodzaj: 'profil', warstwy: [warstwa] }, zmiany)).s;

      expect(osiadanie(zadanie(opor(q), zmiany)).s, `próba ${nr}: ${warstwa.rodzaj}, ${warstwa.stan}`).toBeGreaterThan(naprawde * 0.96);
    }
  });

  it('opór 300 kPa pod stopą 2 × 2 m: ił o IL = 0,40, bo przy 0,41 oporu już brakuje, a M₀ z rys. 7 to 15,3 MPa', () => {
    const dane = zadanie(opor(300));
    const { rodzaj, stan, parametry } = przyjety(dane);
    const bryla = { L: 2, B: 2, D: 1.2 };

    expect(rodzaj).toMatch(/^il/);
    expect(stan).toBeCloseTo(0.4, 9);
    expect(parametry.M0).toBeCloseTo(15.3, 9);
    expect(parametry.fi).toBeCloseTo(13 - (10 * 0.4) / 0.75, 1);
    expect(oporZZalacznikaD(parametry, bryla)).toBeGreaterThanOrEqual(GAMMA_RV * 300);
    expect(oporZZalacznikaD(wymagane(parametryZTablic({ rodzaj, stan: 0.41 }), 'ił'), bryla)).toBeLessThan(GAMMA_RV * 300);
  });

  it('osiada jak jednorodny grunt o tym module: pole pod wykresem naprężeń dzielone przez moduły', () => {
    const dane = zadanie(opor(300));
    const { s, zasieg, nacisk } = osiadanie(dane);
    const { M0, M, ciezar } = przyjety(dane).parametry;
    const czesci = 2000;
    const pole = Array.from({ length: czesci }, (_, i) => rozkladPodSztywna({ L: 2, B: 2, D: 1.2 }, ((i + 0.5) * zasieg) / czesci)).reduce((a, b) => a + b, 0) * (zasieg / czesci);
    const zdjete = ciezar * 1.2;

    expect(Math.abs(s / ((pole * (nacisk - zdjete)) / M0 + (pole * zdjete) / M) - 1)).toBeLessThan(0.005);
  });

  it('piasek o φ = 32°: z rys. 4 i 6 to piasek średni o ID = 0,37, a nie drobny, który musiałby być zagęszczony i sztywniejszy', () => {
    const dane = zadanie({ rodzaj: 'parametry', ciezar: 18, fi: 32, c: 0 });
    const { rodzaj, stan, parametry } = przyjety(dane);

    expect(rodzaj).toBe('piasekSredni');
    expect(Math.abs(stan - (0.2 + (0.8 * (32 - 30.9)) / (36.1 - 30.9)))).toBeLessThan(0.011);
    expect(Math.abs(parametry.M0 - (67.5 + ((stan - 0.3) / 0.1) * (81.5 - 67.5)))).toBeLessThan(0.06);
    expect(wymagane(osiadanie(dane).podloze.warstwy.at(-1), 'warstwa')).toMatchObject({ fi: 32, ciezar: 18, M0: parametry.M0 });
  });

  it('słabsza warstwa głębiej dostaje własny moduł, a warstwa profilu grunt swojego rodzaju', () => {
    const dwie = osiadanie(zadanie({ rodzaj: 'parametry', ciezar: 18, fi: 32, c: 0, slabsza: { strop: 2.2, ciezar: 19, fi: 12, c: 15 } }));
    const profil = osiadanie(zadanie({ rodzaj: 'profil', warstwy: [{ rodzaj: 'piasekSredni', strop: 0, ciezar: 18, fi: 33, c: 0, M0: 90 }, { rodzaj: 'glina', strop: 2.2, ciezar: 20, fi: 15, c: 15 }] }));

    expect(dwie.przyjete.map(({ warstwa }) => warstwa)).toEqual([1, 2]);
    expect(wymagane(dwie.przyjete[1], 'słabsza').grunt.parametry.M0).toBeLessThan(wymagane(dwie.przyjete[0], 'pod stopą').grunt.parametry.M0 / 3);
    expect(profil.przyjete.map(({ warstwa, grunt }) => [warstwa, grunt.rodzaj])).toEqual([[1, 'glina']]);
    expect(wymagane(profil.podloze.warstwy[0], 'piasek').M0).toBe(90);
  });

  it('gdy wszystkie warstwy mają moduł, nic nie jest przyjęte', () => {
    const dane = zadanie({ rodzaj: 'profil', warstwy: [{ rodzaj: 'glina', strop: 0, ciezar: 20, fi: 15, c: 15, M0: 20 }] });

    expect(osiadanie(dane).przyjete).toEqual([]);
    expect(warunek(dane).przyjete).toBeUndefined();
    expect(uwagi(dane)).not.toContain('najbardziej ściśliwego');
  });
});

describe('założenie jest nazwane, a przekroczenie jest pytaniem', () => {
  it('uwaga i kroki mówią, jaki grunt i dlaczego', () => {
    const dane = zadanie(opor(300));
    const rozdzial = wymagane(krokiStopy(dane, policzStope(dane)).find(({ id }) => id === 'osiadanie'), 'rozdział');

    expect(uwagi(dane)).toMatch(/Nie podano warstw gruntu, więc osiadanie, \d+,\d mm, jest dla najbardziej ściśliwego gruntu o takim oporze: ił\D*, IL = 0,40, także głębiej\./);
    expect(rozdzial.uwaga).toContain('Nie podano warstw gruntu');
    expect(rozdzial.czesci.map(({ nazwa }) => nazwa)[0]).toBe('Grunt przyjęty z tablic');
    expect(rozdzial.czesci[0]?.kroki.map(({ wynik }) => wynik)[1]).toBeCloseTo(15.3, 9);
  });

  it('ponad granicą nie ma werdyktu „przekroczone”, tylko pytanie o warstwy, i dobór stopy się nie zmienia', () => {
    const ciasno = zadanie(opor(300), { opcje: { najwiekszeOsiadanie: 5 } });

    expect(warunek(ciasno)).toMatchObject({ przyjete: 'grunt.warstwy', status: 'nieDotyczy' });
    expect(warunek(ciasno).opis).toMatch(/osiądzie \d+,\d mm, a wolno 5,0 mm\. Wpisz warstwy/);
    expect(uwagi(ciasno)).toContain('Wolno 5 mm, więc wpisz warstwy z badań podłoża.');

    const [zwykla, ostra] = [zadanie(opor(300)), ciasno].map((dane) => dobierzStope(dane));

    expect(ostra).toMatchObject({ ok: true, stopa: zwykla?.ok ? zwykla.stopa : null });
  });

  it('spoza tablic mówi, w którą stronę wynik się myli', () => {
    expect(uwagi(zadanie(opor(60), { zestawy: [zestaw(sily(100))] }))).toContain('Tak słabego gruntu nie ma w tablicach PN-81, więc stopa może osiąść bardziej.');
    expect(uwagi(zadanie(opor(9000)))).toContain('Tak mocnego gruntu nie ma w tablicach PN-81, więc stopa osiądzie mniej.');
    expect(uwagi(zadanie(opor(300)))).not.toContain('w tablicach PN-81, więc');
  });
});

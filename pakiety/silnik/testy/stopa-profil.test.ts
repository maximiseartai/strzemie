import { describe, expect, it } from 'vitest';

import { cisnienieWody, dobierzStope, krokiStopy, naprezenieEfektywne, podlozeStopy, policzStope, zGrunt, type DaneStopy, type ProfilGruntu, type WarstwaGruntu } from '../src/stopa/index.ts';

import { losowe } from './pomoc.ts';
import { sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const WODA = 9.81;

const PIASEK: WarstwaGruntu = { rodzaj: 'piasekSredni', strop: 0, ciezar: 17, ciezarPodWoda: 10, fi: 33, c: 0 };

const GLINA: WarstwaGruntu = { rodzaj: 'glina', strop: 2, ciezar: 20, ciezarPodWoda: 10.5, fi: 14, c: 12, cu: 60 };

const profil = (warstwy: readonly WarstwaGruntu[], woda?: number): ProfilGruntu => ({ rodzaj: 'profil', warstwy: [...warstwy], ...(woda === undefined ? null : { woda }) });

const zadanie = (grunt: DaneStopy['grunt'], zmiany: Partial<Zadanie> = {}): DaneStopy => stopa({ L: 2, B: 1.6, h: 0.5, slup: { ksztalt: 'prostokat', L: 350, B: 350 }, glebokosc: 1.2, zasypka: 17, zestawy: [zestaw(sily(420), sily(180))], grunt, ...zmiany });

const podloze = (grunt: ProfilGruntu) => podlozeStopy({ grunt, stopa: { glebokosc: 1 } })!;

describe('naprężenia w gruncie', () => {
  it('nad wodą liczy się cały ciężar, a pod nią ciężar zmniejszony o wypór', () => {
    const p = podloze(profil([PIASEK, GLINA], 1.5));

    expect(naprezenieEfektywne(p, 1)).toBeCloseTo(17, 9);
    expect(naprezenieEfektywne(p, 2)).toBeCloseTo(17 * 1.5 + 10 * 0.5, 9);
    expect(naprezenieEfektywne(p, 4)).toBeCloseTo(17 * 1.5 + 10 * 0.5 + 10.5 * 2, 9);
  });

  it('woda pod ciśnieniem płynie przez glinę w górę i odciąża ją o spadek na metr', () => {
    const wodonosny: WarstwaGruntu = { ...PIASEK, strop: 5, wodaUstabilizowana: 0.5 };
    const p = podloze(profil([PIASEK, GLINA, wodonosny]));
    const ciezarZPrzeplywem = 10.5 - (WODA * (2 - 0.5)) / (5 - 2);

    expect(cisnienieWody(p, 5)).toBeCloseTo(WODA * 4.5, 9);
    expect(naprezenieEfektywne(p, 4) - naprezenieEfektywne(p, 3)).toBeCloseTo(ciezarZPrzeplywem, 9);
  });

  it('gdy woda ustabilizuje się w samej glinie, przepływu nie ma, a mokra jest tylko jej dolna część', () => {
    const p = podloze(profil([PIASEK, GLINA, { ...PIASEK, strop: 5, wodaUstabilizowana: 3 }]));

    expect(cisnienieWody(p, 3)).toBeCloseTo(0, 9);
    expect(naprezenieEfektywne(p, 5)).toBeCloseTo(17 * 2 + 20 + 10.5 * 2, 9);
  });

  it('nie skaczą na żadnej granicy ani zwierciadle', () => {
    const los = losowe(20_261_231);

    for (let nr = 0; nr < 200; nr++) {
      const granice = [los.miedzy(0.4, 2), los.miedzy(2.1, 4), los.miedzy(4.1, 7)];
      const napieta = los.z([1, 2, 3]);
      const warstwy = [0, ...granice].map((strop, i): WarstwaGruntu => ({ ...los.z([PIASEK, GLINA]), strop, ...(i === napieta ? { wodaUstabilizowana: los.miedzy(0, strop + 0.5) } : null) }));
      const woda = los.miedzy(0.2, 5);
      const p = podloze(profil(warstwy, woda));

      for (const z of [...granice, woda]) expect(Math.abs(naprezenieEfektywne(p, z + 1e-7) - naprezenieEfektywne(p, z - 1e-7)), `profil ${nr}, ${z} m`).toBeLessThan(1e-4);
    }
  });
});

describe('profil gruntu', () => {
  it('ten sam grunt podany parametrami i profilem daje ten sam opór', () => {
    const { rodzaj: _, strop: __, ...piasek } = PIASEK;
    const { rodzaj: ___, ciezarPodWoda: ____, ...glina } = GLINA;
    const parametry = policzStope(zadanie({ rodzaj: 'parametry', ciezar: piasek.ciezar, fi: piasek.fi, c: 0, woda: 0.8, slabsza: glina })).grunt;
    const warstwy = policzStope(zadanie(profil([{ ...PIASEK, ciezarPodWoda: piasek.ciezar - WODA }, { ...GLINA, ciezarPodWoda: GLINA.ciezar - WODA }], 0.8))).grunt;

    expect(warstwy.zOdplywem!.Rd).toBeCloseTo(parametry.zOdplywem!.Rd, 9);
    expect(warstwy.przesuw).toEqual(parametry.przesuw);
    expect(warstwy.zOdplywem!.Vd).toBeCloseTo(parametry.zOdplywem!.Vd, 9);
  });

  it('sprawdza każdą warstwę do dwóch szerokości pod spodem i mówi o głębszych', () => {
    const dane = zadanie(profil([PIASEK, GLINA, { ...PIASEK, strop: 3 }, { ...GLINA, strop: 4 }, { ...GLINA, rodzaj: 'il', strop: 4.5 }]));
    const { sprawdzenia } = policzStope(dane);

    expect(sprawdzenia.filter(({ id }) => id.startsWith('nosnoscWarstwy')).map(({ nazwa }) => nazwa)).toEqual(['Glina na 2,0 m', 'Piasek średni na 3,0 m', 'Glina na 4,0 m']);
    expect(krokiStopy(dane, policzStope(dane)).find(({ id }) => id === 'grunt')!.uwaga).toContain('Warstw głębiej niż dwie szerokości');
    expect(krokiStopy(dane, policzStope(dane)).find(({ id }) => id === 'warstwy')!.czesci.map(({ nazwa }) => nazwa.replace(/, .*/, ''))).toEqual(['Glina na 2,0 m', 'Piasek średni na 3,0 m', 'Glina na 4,0 m']);
  });

  it('kroki każdej warstwy prowadzą od siły pod stopą do jej wykorzystania i zgadzają się z wynikiem', () => {
    const dane = zadanie(profil([PIASEK, GLINA, { ...PIASEK, strop: 3 }], 1.6), { zestawy: [zestaw(sily(420, { HB: 30, ML: 40 }), sily(180, { HL: -20 }))] });
    const policzone = policzStope(dane);
    const { czesci } = krokiStopy(dane, policzone).find(({ id }) => id === 'warstwy')!;

    expect(czesci).toHaveLength(policzone.grunt.warstwy.length);

    for (const [nr, { kroki }] of czesci.entries()) {
      const { zastepczy, Rd, Vd, wytezenie, kombinacja } = policzone.grunt.warstwy[nr]!;
      const krok = (symbol: string) => kroki.find((k) => k.symbol === symbol)!.wynik;
      const { slup, efektywne } = policzone.kombinacje[kombinacja]!.charakterystyczne;

      expect(krok('V_z')).toBeCloseTo(efektywne.V + zastepczy.ciezarBryly - zastepczy.wyporBryly, 6);
      expect(krok('M_{z,B}')).toBeCloseTo(efektywne.M.B + slup.H.B * zastepczy.h, 6);
      expect(krok('M_{z,L}')).toBeCloseTo(efektywne.M.L + slup.H.L * zastepczy.h, 6);
      expect(krok('e_{z,B}')).toBeCloseTo(krok('M_{z,B}') / krok('V_z'), 9);
      expect(krok("B'")).toBeCloseTo(zastepczy.rzut.B - 2 * Math.abs(krok('e_{z,B}')), 9);
      expect(krok('R_d')).toBeCloseTo(Rd, 9);
      expect(kroki.at(-1)!.wynik).toBeCloseTo(100 * wytezenie, 9);
      expect(Vd / Rd).toBeCloseTo(wytezenie, 9);
    }
  });

  it('przez glinę nacisk rozchodzi się mniej niż przez piasek', () => {
    const nad = (gorna: WarstwaGruntu) => policzStope(zadanie(profil([{ ...gorna, strop: 0 }, { ...GLINA, strop: 2 }]))).grunt.warstwy[0]!.zastepczy.poszerzenie.B;

    expect(nad(PIASEK)).toBeCloseTo(0.8 / 3, 9);
    expect(nad(GLINA)).toBeCloseTo(0.8 / 4, 9);
  });

  it('woda pod szeroką ławą odciąża grunt na całą szerokość ławy, a nie na metr jej długości', () => {
    const lawa = { rodzaj: 'lawa', L: 1, B: 2, h: 0.4, slup: { ksztalt: 'prostokat', L: 1000, B: 300 }, glebokosc: 1, zestawy: [zestaw(sily(200))] } as const;
    const pod = (ciezarPod: number, woda?: number) => policzStope(zadanie({ rodzaj: 'parametry', ciezar: 18, ciezarPod, fi: 30, c: 0, ...(woda === undefined ? null : { woda }) }, { ...lawa, zestawy: [...lawa.zestawy] })).grunt.zOdplywem!.Rd;

    expect(pod(18, 2)).toBeCloseTo(pod(18 - WODA / 2), 6);
  });

  it('woda pod ciśnieniem wypycha dno wykopu, gdy korek jest za lekki', () => {
    const wyparcie = (ustabilizowana: number) => policzStope(zadanie(profil([PIASEK, GLINA, { ...PIASEK, strop: 4, wodaUstabilizowana: ustabilizowana }]))).sprawdzenia.find(({ id }) => id === 'wyparcieDna')!;
    const korek = 0.9 * (17 * 0.8 + (10.5 + WODA) * 2);

    expect(wyparcie(1)).toMatchObject({ status: 'spelnione' });
    expect(wyparcie(1).granica).toBeCloseTo(korek, 6);
    expect(wyparcie(-2)).toMatchObject({ status: 'przekroczone', wartosc: WODA * 6 });
    expect(policzStope(zadanie(profil([PIASEK, GLINA]))).sprawdzenia.some(({ id }) => id === 'wyparcieDna')).toBe(false);
  });

  it('warstwy nie po kolei nie przechodzą', () => {
    expect(zGrunt.safeParse(profil([{ ...PIASEK, strop: 0.5 }])).success).toBe(false);
    expect(zGrunt.safeParse(profil([PIASEK, GLINA, { ...PIASEK, strop: 1 }])).success).toBe(false);
  });
});

const doDobrania = (B: number, dane: DaneStopy): DaneStopy => ({ ...dane, stopa: { ...dane.stopa, stopnie: [{ ...dane.stopa.stopnie[0]!, B, L: B }] } });

describe('dobór nad słabą warstwą', () => {
  it('znajduje najmniejszą kwadratową stopę, choć większa bywa gorsza', () => {
    const dane = zadanie(profil([PIASEK, { ...GLINA, strop: 3.1, fi: 10, c: 8 }]), { zestawy: [zestaw(sily(900), sily(300))] });
    const dobor = dobierzStope(dane, { modul: 0.1, modulWysokosci: 0.05, proporcja: 1, najwiekszyBok: 6, najmniejszaWysokosc: 0.5, srednice: [16] });

    if (!dobor.ok) throw new Error(dobor.powod);

    const { B, h } = dobor.stopa.stopnie[0]!;
    const grunt = (bok: number) => policzStope(doDobrania(bok, { ...dane, stopa: { ...dane.stopa, stopnie: [{ L: bok, B: bok, h }] } })).sprawdzenia.filter(({ id, status }) => /^(?:nosnosc|odrywanie|rdzen|obrot)/.test(id) && status === 'przekroczone');

    expect(grunt(B)).toEqual([]);

    for (let bok = 0.5; bok < B - 0.05; bok += 0.1) expect(grunt(bok), `bok ${bok}`).not.toEqual([]);
  });
});

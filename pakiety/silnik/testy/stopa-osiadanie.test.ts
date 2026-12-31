import { describe, expect, it } from 'vitest';

import { krokiStopy, OPCJE_STOPY, policzStope, rozkladPodSztywna, type DaneStopy, type OpcjeStopy, type WarstwaGruntu } from '../src/stopa/index.ts';
import { policzOsiadanie, rozkladPodSrodkiem, type DaneOsiadania } from '../src/stopa/osiadanie.ts';

import { sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const PIASEK: WarstwaGruntu = { rodzaj: 'piasekSredni', strop: 0, ciezar: 18, fi: 33, c: 0, M0: 90, M: 100 };

const GLINA: WarstwaGruntu = { rodzaj: 'glina', strop: 3, ciezar: 20, fi: 15, c: 15, cu: 70, M0: 20, M: 33 };

const zadanie = (warstwy: readonly WarstwaGruntu[], zmiany: Partial<Zadanie> = {}): DaneStopy => stopa({
  L: 2.4, B: 2, h: 0.5, slup: { ksztalt: 'prostokat', L: 350, B: 350 }, glebokosc: 1.2, zasypka: 18, zestawy: [zestaw(sily(600), sily(250))], grunt: { rodzaj: 'profil', warstwy: [...warstwy] }, ...zmiany,
});

function calka(f: (x: number) => number, od: number, dokad: number, czesci = 400): number {
  const krok = (dokad - od) / czesci;

  return Array.from({ length: czesci }, (_, i) => f(od + (i + 0.5) * krok)).reduce((a, b) => a + b, 0) * krok;
}

const zSilyPunktowej = (x: number, y: number, z: number): number => (3 * z ** 3) / (2 * Math.PI * Math.hypot(x, y, z) ** 5);

describe('rozkład nacisku w głąb', () => {
  it('pod środkiem jest całką z sił skupionych Boussinesqa', () => {
    const [L, B, z] = [3, 2, 1.7];
    const suma = calka((x) => calka((y) => zSilyPunktowej(x, y, z), -B / 2, B / 2, 120), -L / 2, L / 2, 120);

    expect(rozkladPodSrodkiem({ L, B, D: 0 }, z)).toBeCloseTo(suma, 4);
  });

  it('pod sztywną stopą jest średnią z całej podstawy', () => {
    const [L, B, z] = [2.4, 1.6, 1.1];
    const naroze = (l: number, b: number) => rozkladPodSrodkiem({ L: 2 * l, B: 2 * b, D: 0 }, z) / 4;
    const w = (x: number, y: number) => naroze(x, y) + naroze(L - x, y) + naroze(x, B - y) + naroze(L - x, B - y);
    const srednia = calka((x) => calka((y) => w(x, y), 0, B, 60), 0, L, 60) / (L * B);

    expect(rozkladPodSztywna({ L, B, D: 0 }, z)).toBeCloseTo(srednia, 4);
  });

  it('bardzo długa stopa to ława', () => {
    expect(rozkladPodSztywna({ L: 5000, B: 1.8, D: 0 }, 2.5)).toBeCloseTo(rozkladPodSztywna({ L: null, B: 1.8, D: 0 }, 2.5), 3);
    expect(rozkladPodSrodkiem({ L: 5000, B: 1.8, D: 0 }, 2.5)).toBeCloseTo(rozkladPodSrodkiem({ L: null, B: 1.8, D: 0 }, 2.5), 6);
  });
});

const jednorodny = (zmiany: Partial<DaneOsiadania>): DaneOsiadania => ({ podstawa: { L: 2, B: 2, D: 1 }, nacisk: 200, pierwotne: (z) => 18 * z, warstwy: [{ strop: 0, nazwa: 'Piasek', M0: 50, M: 80 }], odprezenie: 'sztywne', ...zmiany });

const wynik = (dane: DaneOsiadania) => {
  const przebieg = policzOsiadanie(dane);

  if ('bezModulu' in przebieg) throw new Error(przebieg.bezModulu);

  return przebieg;
};

describe('osiadanie', () => {
  it('w jednym gruncie to pole pod wykresem naprężeń dzielone przez moduł', () => {
    const { s, zasieg } = wynik(jednorodny({ krok: 0.01 }));
    const pole = calka((z) => rozkladPodSztywna({ L: 2, B: 2, D: 1 }, z), 0, zasieg);

    expect(s).toBeCloseTo((pole * (200 - 18)) / 50 + (pole * 18) / 80, 3);
  });

  it('kończy się tam, gdzie dodatkowe naprężenie to 20% pierwotnego', () => {
    const { zasieg } = wynik(jednorodny({ krok: 0.001 }));

    expect((rozkladPodSztywna({ L: 2, B: 2, D: 1 }, zasieg) * (200 - 18)) / (18 * (1 + zasieg))).toBeCloseTo(0.2, 3);
  });

  it('zwykły podział na warstewki myli się najwyżej o 3% i na bezpieczną stronę', () => {
    for (const B of [0.8, 1.5, 3, 5]) {
      const podstawa = { L: 1.3 * B, B, D: 1 };
      const [zwykle, gesto] = [wynik(jednorodny({ podstawa })).s, wynik(jednorodny({ podstawa, krok: B / 400 })).s];

      expect(zwykle / gesto, `B = ${B}`).toBeGreaterThan(0.999);
      expect(zwykle / gesto, `B = ${B}`).toBeLessThan(1.03);
    }
  });

  it('pominięte odprężenie zmniejsza osiadanie dokładnie o część wtórną', () => {
    const [pelne, krotkaBudowa] = [wynik(jednorodny({})), wynik(jednorodny({ odprezenie: 'pominiete' }))];
    const wtorna = pelne.warstewki.reduce((suma, { od, dokad, wtorne }) => suma + ((dokad - od) * wtorne) / 80, 0);

    expect(pelne.s - krotkaBudowa.s).toBeCloseTo(wtorna, 9);
  });

  it('miękką warstwę nad co najmniej dwa razy sztywniejszą liczy do końca', () => {
    const [sztywniejsza, podobna] = [30, 29].map((M0) => wynik(jednorodny({ warstwy: [{ strop: 0, nazwa: 'Glina', M0: 15 }, { strop: 8, nazwa: 'Żwir', M0 }] })).zasieg);

    expect(sztywniejsza).toBeCloseTo(7, 9);
    expect(podobna).toBeLessThan(5);
  });

  it('ława osiada jak pasmo, a nie jak kwadrat 1 na 1 m', () => {
    const lawa = policzStope(zadanie([PIASEK], { rodzaj: 'lawa', L: 1, B: 1.8, slup: { ksztalt: 'prostokat', L: 1000, B: 300 }, zestawy: [zestaw(sily(180), sily(60))] })).osiadanie!;
    const metr = wynik({ podstawa: { L: 1, B: 1.8, D: 1.2 }, nacisk: lawa.nacisk, pierwotne: (z) => 18 * z, warstwy: [{ strop: 0, nazwa: '', M0: 90, M: 100 }], odprezenie: 'sztywne' });

    expect(lawa.s / metr.s).toBeGreaterThan(2);
  });
});

const zOpcjami = (opcje: Partial<OpcjeStopy>) => policzStope(zadanie([PIASEK, GLINA], { opcje }));

describe('osiadanie w stopie', () => {
  it('nacisk to siła charakterystyczna na całą podstawę, a warunek stoi przy użytkowalności', () => {
    const { osiadanie, kombinacje, sprawdzenia, nieObejmuje } = policzStope(zadanie([PIASEK, GLINA]));

    expect(osiadanie!.nacisk).toBeCloseTo(kombinacje[osiadanie!.kombinacja]!.charakterystyczne.efektywne.V / 4.8, 9);
    expect(sprawdzenia.find(({ id }) => id === 'osiadanieStopy')).toMatchObject({ grupa: 'uzytkowalnosc', jednostka: 'mm', granica: OPCJE_STOPY.najwiekszeOsiadanie, wartosc: osiadanie!.s });
    expect(nieObejmuje.map(({ id }) => id)).toEqual(['roznicaOsiadan']);
  });

  it('granicę i odprężenie zmienia się w założeniach', () => {
    expect(zOpcjami({ odprezenie: 'pominiete' }).osiadanie!.s).toBeLessThan(zOpcjami({}).osiadanie!.s);
    expect(zOpcjami({ najwiekszeOsiadanie: 1 }).sprawdzenia.find(({ id }) => id === 'osiadanieStopy')!.status).toBe('przekroczone');
  });

  it('torfu nie ma w tablicach, więc bez modułu M₀ w zasięgu program mówi, co wpisać, a niżej torf mu nie przeszkadza', () => {
    const { M0: _, M: __, ...glina } = GLINA;
    const bezModulu = { ...glina, rodzaj: 'torf' } as const;
    const { osiadanie, uwagi, nieObejmuje, sprawdzenia } = policzStope(zadanie([PIASEK, bezModulu]));

    expect(osiadanie).toBeNull();
    expect(uwagi.map(({ tresc }) => tresc).join(' ')).toContain('Wpisz moduł M₀, który ma torf, a program policzy osiadanie.');
    expect(nieObejmuje.some(({ id }) => id === 'osiadanie')).toBe(true);
    expect(sprawdzenia.some(({ id }) => id === 'osiadanieStopy')).toBe(false);
    expect(policzStope(zadanie([PIASEK, { ...bezModulu, strop: 30 }])).osiadanie).not.toBeNull();
  });

  it('suma warstewek z tabeli to osiadanie, a kroki mają własny rozdział', () => {
    const dane = zadanie([PIASEK, GLINA]);
    const policzone = policzStope(dane);
    const { s, warstewki, zasieg } = policzone.osiadanie!;
    const rozdzial = krokiStopy(dane, policzone).find(({ id }) => id === 'osiadanie')!;

    expect(warstewki.reduce((suma, w) => suma + w.s, 0)).toBeCloseTo(s, 9);
    expect(warstewki.at(-1)!.dokad).toBeCloseTo(1.2 + zasieg, 9);
    expect(warstewki.some(({ od, dokad }) => od < 3 - 1e-9 && dokad > 3 + 1e-9)).toBe(false);
    expect(rozdzial.czesci[0]!.kroki.at(-1)!.wynik).toBe(s);
    expect(rozdzial.uwaga).toContain('Sąsiednie stopy');
  });
});

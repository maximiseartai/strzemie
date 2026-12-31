import { expect, it } from 'vitest';

import { policzSzybko, przeszukaj, type Belka, type Zadanie } from '../src/index.ts';

const SREDNICE = [12, 14, 16, 20, 25, 28, 32] as const;

const GORNE = [10, 12, 16, 20] as const;

const STRZEMIONA = [6, 8, 10, 12] as const;

const ROZSTAWY = [75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 350, 400] as const;

const W_JEDNEJ_KOMORCE = SREDNICE.length * 9 * GORNE.length * STRZEMIONA.length * 2 * ROZSTAWY.length;

const FYK = 500;

const FYD = FYK / 1.15;

const KRUSZYWO = 16;

const pole = (n: number, fi: number): number => n * Math.PI * (fi / 2) ** 2;

interface Komorka {
  readonly fck: number;
  readonly b: number;
  readonly h: number;
  readonly L: number;
  readonly g: number;
  readonly q: number;
  readonly c: number;
  readonly podpora?: number;
}

const zadanie = ({ fck, b, h, L, g, q, c, podpora = 250 }: Komorka): Zadanie => ({
  L, g, q, psi0: 0.7, psi2: 0.3, betony: [fck], otulina: c, szerokosci: [b], wysokosci: [h], podpora, wMax: 0.3, ugiecie: 250, ceny: { beton: { [fck]: 400 }, stal: 6, deskowanie: 90 },
});

const obliczeniowe = ({ b, h, g, q }: Komorka): number => {
  const G = g + 25 * (b / 1000) * (h / 1000);

  return Math.max(1.35 * G + 1.5 * 0.7 * q, 0.85 * 1.35 * G + 1.5 * q);
};

const smukla = ({ L, b, h }: Komorka): boolean => L / b > 50 / (h / b) ** (1 / 3) || h / b > 2.5;

interface Uklad {
  readonly fiStrz: number;
  readonly fiDol: number;
  readonly nDol: number;
  readonly d: number;
}

const ukladyPretow = ({ h, c }: Komorka): Uklad[] =>
  STRZEMIONA.flatMap((fiStrz) => SREDNICE.flatMap((fiDol) => [2, 3, 4, 5, 6, 7, 8, 9, 10].map((nDol) => ({ fiStrz, fiDol, nDol, d: h - c - fiStrz - fiDol / 2 }))));

function pretyPodluzneZgodneZNorma({ fck, b, h, c }: Komorka, { fiStrz, fiDol, nDol, d }: Uklad): boolean {
  const odstep = (b - 2 * c - 2 * fiStrz - nDol * fiDol) / (nDol - 1);

  const otulinyWystarcza = c - 10 >= fiStrz && c + fiStrz - 10 >= fiDol;

  const fctm = 0.3 * fck ** (2 / 3);

  const najmniej = Math.max(((0.26 * fctm) / FYK) * b * d, 0.0013 * b * d);

  return odstep >= Math.max(fiDol, KRUSZYWO + 5, 20) && otulinyWystarcza && pole(nDol, fiDol) >= najmniej && pole(nDol, fiDol) <= 0.04 * b * h;
}

interface Strzemiona {
  readonly fiGora: number;
  readonly ramiona: 2 | 4;
  readonly rozstaw: number;
}

const strzemionaIGora = GORNE.flatMap((fiGora) => ([2, 4] as const).flatMap((ramiona) => ROZSTAWY.map((rozstaw): Strzemiona => ({ fiGora, ramiona, rozstaw }))));

function resztaZgodnaZNorma({ fck, b, c }: Komorka, { fiStrz, d }: Uklad, { fiGora, ramiona, rozstaw }: Strzemiona, MEd: number): boolean {
  const miedzyPretamiGory = b - 2 * c - 2 * fiStrz - 2 * fiGora;

  const miedzyRamionami = (b - 2 * c - fiStrz) / (ramiona - 1);

  return pole(2, fiGora) * FYD * 0.9 * d >= 0.15 * MEd && miedzyPretamiGory >= KRUSZYWO + 5 && miedzyRamionami <= Math.min(0.75 * d, 600)
    && rozstaw <= 0.75 * d && pole(ramiona, fiStrz) / (rozstaw * b) >= (0.08 * Math.sqrt(fck)) / FYK;
}

function zNormy(k: Komorka) {
  const qEd = obliczeniowe(k);

  const MEd = (qEd * k.L ** 2) / 8;

  const reakcja = (qEd * k.L) / 2;

  const { podpora = 250, b, h, fck, c } = k;

  const wezel = 0.85 * (1 - fck / 250) * (fck / 1.4);

  const wynik = { konstrukcja: 0, scinanie: 0, docisk: 0, policzone: 0 };

  for (const uklad of ukladyPretow(k)) {
    if (!pretyPodluzneZgodneZNorma(k, uklad)) {
      wynik.konstrukcja += strzemionaIGora.length;
      continue;
    }

    if (pole(uklad.nDol, uklad.fiDol) * FYD * uklad.d < MEd) continue;

    for (const s of strzemionaIGora) {
      if (!resztaZgodnaZNorma(k, uklad, s, MEd)) {
        wynik.konstrukcja++;
        continue;
      }

      wynik.policzone++;

      const { d, ...prety } = uklad;

      const belka: Belka = { b, h, bf: b, hf: 0, fck, c, ...prety, ...s, nDol2: 0, nGora: 2, L: k.L, Mqp: 1, schemat: 'swobodna' };

      const { MRd, VRd } = policzSzybko(belka);

      if (MRd * 1e6 < MEd) continue;

      if (VRd * 1e3 < qEd * (k.L / 2 - podpora / 2 - d)) {
        wynik.scinanie++;
        continue;
      }

      const ctg = Math.min(2, Math.max(1, (2 * reakcja) / (VRd * 1e3)));

      const sin2 = 1 / (1 + ctg ** 2);

      if (reakcja / (podpora * b) / sin2 > wezel) wynik.docisk++;
    }
  }

  return wynik;
}

const KOMORKI: readonly (readonly [co: string, komorka: Komorka])[] = [
  ['słaby beton, decyduje 0,0013·b·d', { fck: 20, b: 300, h: 640, L: 4000, g: 5, q: 4, c: 25 }],
  ['mocny beton, decyduje 0,26·f_ctm/f_yk', { fck: 40, b: 300, h: 600, L: 5000, g: 8, q: 6, c: 30 }],
  ['mały przekrój, w którym prętów bywa za dużo', { fck: 30, b: 160, h: 190, L: 1500, g: 6, q: 6, c: 30 }],
  ['duży moment, więc pręty górne przy podporze też muszą być grube', { fck: 30, b: 400, h: 650, L: 6100, g: 45, q: 55, c: 30 }],
  ['szeroka belka, w której dwa ramiona stoją za daleko od siebie', { fck: 25, b: 450, h: 450, L: 5500, g: 25, q: 25, c: 30 }],
  ['wysoka i szeroka belka, w której ramiona dzieli ponad 600 mm', { fck: 25, b: 690, h: 900, L: 7000, g: 30, q: 20, c: 30 }],
  ['prawie samo obciążenie stałe, więc decyduje (6.10a)', { fck: 30, b: 300, h: 500, L: 5500, g: 60, q: 10, c: 30 }],
  ['cienka otulina', { fck: 25, b: 250, h: 400, L: 4500, g: 10, q: 8, c: 20 }],
  ['krótka belka z dużą siłą na wąskiej podporze', { fck: 25, b: 250, h: 600, L: 3000, g: 80, q: 120, c: 30, podpora: 150 }],
  ['ta sama siła na szerszej podporze', { fck: 35, b: 250, h: 600, L: 3000, g: 80, q: 120, c: 30, podpora: 220 }],
];

it.each(KOMORKI)('odrzuca dokładnie te warianty, których nie dopuszcza norma: %s (8.2(2), 4.4.1.2(3), 9.2.1.1, 9.2.1.2(1), 9.2.2(5), (6) i (8), 6.2.1(8), 6.5.4(4))', (_, komorka) => {
  const { odrzucone: { konstrukcja, scinanie, docisk }, policzone, przejrzane } = przeszukaj(zadanie(komorka), { od: 0, do: 1 });

  expect(przejrzane).toBe(W_JEDNEJ_KOMORCE);
  expect({ konstrukcja, scinanie, docisk, policzone }).toEqual(zNormy(komorka));
});

it('przykłady dotykają każdego z tych warunków', () => {
  const razem = KOMORKI.map(([, komorka]) => zNormy(komorka));

  for (const co of ['konstrukcja', 'scinanie', 'docisk', 'policzone'] as const) expect(Math.max(...razem.map((w) => w[co])), co).toBeGreaterThan(0);
});

const NISKA = { fck: 30, g: 5, q: 5, c: 25 } as const;

it.each([
  ['tarcza, L < 3h, 5.3.1(3)', { ...NISKA, b: 300, h: 600, L: 1799 }, false],
  ['jeszcze belka, L = 3h, 5.3.1(3)', { ...NISKA, b: 300, h: 600, L: 1800 }, true],
  ['wyższa niż 2,5 szerokości, 5.9(3)', { ...NISKA, b: 200, h: 510, L: 4000 }, false],
  ['równo 2,5 szerokości, 5.9(3)', { ...NISKA, b: 200, h: 500, L: 4000 }, true],
  ['tak długa, że wyboczy się w bok, 5.9(3)', { ...NISKA, b: 200, h: 400, L: 7950 }, false],
  ['tuż przed tą granicą, 5.9(3)', { ...NISKA, b: 200, h: 400, L: 7930 }, true],
  ['wysokość, od której potrzeba prętów na bokach, 7.3.3(3)', { ...NISKA, b: 500, h: 1000, L: 6000 }, false],
  ['tuż przed tą wysokością, 7.3.3(3)', { ...NISKA, b: 500, h: 990, L: 6000 }, true],
] as const)('%s', (_, komorka, liczySie) => {
  const { policzone, odrzucone } = przeszukaj(zadanie(komorka), { od: 0, do: 1 });

  expect(policzone > 0).toBe(liczySie);

  if (!liczySie) expect(odrzucone.konstrukcja).toBe(W_JEDNEJ_KOMORCE);
  else expect(smukla(komorka)).toBe(false);
});

/** Ściana i płyta, od których się zaczyna. Obie są zadaniami, których wynik jest znany z innego źródła. */
import { PARAMETRY_PL } from '@strzemie/silnik';
import type { Naroze, Plyta, Powierzchnia, Tarcza } from '@strzemie/powierzchnie';

const { gammaC, gammaS, alfaCC, kombinacja, gammaGsup, gammaGinf, gammaQ, ksi } = PARAMETRY_PL;

export const WSPOLCZYNNIKI: Powierzchnia['parametry'] = { gammaC, gammaS, alfaCC, kombinacja, gammaGsup, gammaGinf, gammaQ, ksi };

/** Obciążenia wpisane już ze współczynnikami. Beton i stal zachowują swoje. */
export const bezWspolczynnikow = (p: Powierzchnia['parametry']): Powierzchnia['parametry'] => ({ ...p, gammaGsup: 1, gammaGinf: 1, gammaQ: 1, ksi: 1 });

const prostokat = (l: number, h: number): Naroze[] => [{ id: 'A', x: 0, y: 0 }, { id: 'B', x: l, y: 0 }, { id: 'C', x: l, y: h }, { id: 'D', x: 0, y: h }];

const wspolne = { rodzaj: 'powierzchnia', wersja: 1, otwory: [], przypadki: [{ id: 'z1', nazwa: '', dzialanie: 'G' }] } satisfies Partial<Powierzchnia>;

/**
 * Belka-ściana 5,4 × 3 m na dwóch słupach 40 cm, po 150 kN/m górą i dołem: Eurocode 2 Worked Examples, przykład 6.8, z oknem, którego tam nie ma.
 * Obciążenia są w źródle obliczeniowe, a f_yd = 391,3 MPa to 500/1,278.
 */
export const scianaZOknem = (): Tarcza => ({
  ...wspolne, praca: 'tarcza', nazwa: 'Ściana z oknem', obrys: prostokat(5.4, 3), grubosc: 250,
  otwory: [{ id: 'O1', ksztalt: 'wielokat', naroza: [{ id: 'O1a', x: 2, y: 1 }, { id: 'O1b', x: 3.4, y: 1 }, { id: 'O1c', x: 3.4, y: 2.1 }, { id: 'O1d', x: 2, y: 2.1 }] }],
  materialy: { beton: 'C25/30', stal: 'B500SP', ciezar: 25 }, zbrojenie: { otulina: 30, srednica: 12 },
  parametry: { ...bezWspolczynnikow(WSPOLCZYNNIKI), gammaC: 1.5, gammaS: 500 / 391.3 },
  podpory: [
    { id: 'P1', rodzaj: 'slup', krawedz: 'A', s: 0.2, szerokosc: 400, x: 'zablokowany', y: 'zablokowany' },
    { id: 'P2', rodzaj: 'slup', krawedz: 'A', s: 5.2, szerokosc: 400, x: 'wolny', y: 'zablokowany' },
  ],
  obciazenia: [
    { id: 'q1', rodzaj: 'krawedziowe', przypadek: 'z1', krawedz: 'C', q: 150 },
    { id: 'q2', rodzaj: 'krawedziowe', przypadek: 'z1', krawedz: 'A', q: 150 },
  ],
});

/** Płyta kwadratowa, swobodnie podparta, ν = 0: moment w środku 0,0368·q·l² (research/22c, zadanie 15). */
export const plytaKwadratowa = (): Plyta => ({
  ...wspolne, praca: 'plyta', nazwa: 'Płyta', obrys: prostokat(6, 6), grubosc: 160,
  materialy: { beton: 'C25/30', stal: 'B500SP', ciezar: 25, poisson: 0 }, zbrojenie: { otulina: 25, srednica: 10 },
  parametry: WSPOLCZYNNIKI, podpory: ['A', 'B', 'C', 'D'].map((krawedz, i) => ({ id: `P${i + 1}`, rodzaj: 'krawedz', krawedz, ugiecie: 'zablokowany', obrot: 'wolny' })),
  obciazenia: [{ id: 'q1', rodzaj: 'powierzchniowe', przypadek: 'z1', q: 10 }],
});

/** Kartka, na której nic jeszcze nie stoi. */
export function pusta(praca: Powierzchnia['praca']): Powierzchnia {
  const wzor = praca === 'tarcza' ? scianaZOknem() : plytaKwadratowa();

  return { ...wzor, nazwa: praca === 'tarcza' ? 'Ściana' : 'Płyta', obrys: [], otwory: [], podpory: [], obciazenia: [], parametry: WSPOLCZYNNIKI, materialy: { beton: 'C25/30', stal: 'B500SP', ciezar: 25 } };
}

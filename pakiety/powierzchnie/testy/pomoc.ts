/** Dokumenty i rozwiązania zamknięte do testów. */
import { PARAMETRY_PL } from '@strzemie/silnik';
import type { Naroze, Plyta, Punkt, Tarcza } from '../src/index.ts';

export const prostokat = (l: number, h: number): Naroze[] => [{ id: 'dol', x: 0, y: 0 }, { id: 'prawa', x: l, y: 0 }, { id: 'gora', x: l, y: h }, { id: 'lewa', x: 0, y: h }];

const { gammaC, gammaS, alfaCC, kombinacja, gammaGsup, gammaGinf, gammaQ, ksi } = PARAMETRY_PL;
const wspolne = {
  rodzaj: 'powierzchnia', wersja: 1, nazwa: 'Próba', otwory: [],
  materialy: { beton: 'C30/37', stal: 'B500SP', ciezar: 25 },
  zbrojenie: { otulina: 30, srednica: 12 },
  przypadki: [{ id: 'P', nazwa: 'Obciążenie', dzialanie: 'G' }],
  parametry: { gammaC, gammaS, alfaCC, kombinacja, gammaGsup, gammaGinf, gammaQ, ksi },
} as const;

export const tarcza = (v: Partial<Tarcza> & Pick<Tarcza, 'obrys' | 'podpory' | 'obciazenia'>): Tarcza =>
  ({ ...structuredClone(wspolne) as unknown as Tarcza, praca: 'tarcza', grubosc: 250, ...v });

export const plyta = (v: Partial<Plyta> & Pick<Plyta, 'obrys' | 'podpory' | 'obciazenia'>): Plyta =>
  ({ ...structuredClone(wspolne) as unknown as Plyta, praca: 'plyta', grubosc: 200, ...v });

/** Belka-ściana 5,4 × 3 m na dwóch słupach 400 mm, obciążona górą i dołem po 150 kN/m: ECP, Eurocode 2 Worked Examples, przykład 6.8. */
export const belkaSciana = (v: Partial<Tarcza> = {}): Tarcza => tarcza({
  obrys: prostokat(5.4, 3),
  podpory: [
    { id: 'L', rodzaj: 'slup', krawedz: 'dol', s: 0.2, szerokosc: 400, x: 'zablokowany', y: 'zablokowany' },
    { id: 'R', rodzaj: 'slup', krawedz: 'dol', s: 5.2, szerokosc: 400, x: 'wolny', y: 'zablokowany' },
  ],
  obciazenia: [
    { id: 'nad', rodzaj: 'krawedziowe', przypadek: 'P', krawedz: 'gora', q: 150 },
    { id: 'pod', rodzaj: 'krawedziowe', przypadek: 'P', krawedz: 'dol', q: 150 },
  ],
  ...v,
});

/** Naprężenia przy otworze o promieniu `a` w nieskończonej tarczy rozciąganej wzdłuż x (Kirsch 1898). Otwór stoi w początku układu. */
export function kirsch({ x, y }: Punkt, a: number, s: number): [number, number, number] {
  const r = Math.hypot(x, y);
  const [q, q4] = [(a / r) ** 2, (a / r) ** 4];
  const t = Math.atan2(y, x);
  const [c2, s2, c4, s4] = [Math.cos(2 * t), Math.sin(2 * t), Math.cos(4 * t), Math.sin(4 * t)];
  return [
    s * (1 - q * (1.5 * c2 + c4) + 1.5 * q4 * c4),
    s * (-q * (0.5 * c2 - c4) - 1.5 * q4 * c4),
    s * (-q * (0.5 * s2 + s4) + 1.5 * q4 * s4),
  ];
}

/** Rząd zbieżności z dwóch błędów, gdy boki skrócono `ile` razy. */
export const rzad = (e1: number, e2: number, ile = 2): number => Math.log(e1 / e2) / Math.log(ile);

export const okno = (x: number, y: number, b: number, h: number, id = `O${x}/${y}`): Tarcza['otwory'][number] =>
  ({ id, ksztalt: 'wielokat', naroza: [{ id: `${id}a`, x, y }, { id: `${id}b`, x: x + b, y }, { id: `${id}c`, x: x + b, y: y + h }, { id: `${id}d`, x, y: y + h }] });

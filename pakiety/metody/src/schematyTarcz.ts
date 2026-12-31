import { wymagane } from '@strzemie/silnik/wspolne';
import type { ObciazenieTarczy, PodporaTarczy, RodzajPodporyTarczy, SchematTarcz, TarczaUkladu, Wezelek } from './ukladTarcz.ts';

const RZYMSKIE = ['I', 'II', 'III', 'IV'] as const;

const rzymska = (i: number): string => wymagane(RZYMSKIE[i], `numer tarczy ${i + 1}`);

type Obrys = readonly Wezelek[];

const prostokat = ([x0, y0]: Wezelek, [x1, y1]: Wezelek, naBokach: { dol?: readonly number[]; gora?: readonly number[] } = {}): Obrys => [[x0, y0], ...(naBokach.dol ?? []).map((x): Wezelek => [x, y0]), [x1, y0], [x1, y1], ...(naBokach.gora ?? []).toReversed().map((x): Wezelek => [x, y1]), [x0, y1]];

const pelne = (...obrysy: readonly Obrys[]): TarczaUkladu[] => obrysy.map((obrys, i) => ({ nazwa: rzymska(i), obrys }));

const pretowe = (...obrysy: readonly Obrys[]): TarczaUkladu[] => obrysy.map((obrys, i) => ({ nazwa: rzymska(i), obrys, otwarta: true }));

const podpory = (...opis: readonly (readonly [Wezelek, ...RodzajPodporyTarczy[]])[]): PodporaTarczy[] => opis.flatMap(([punkt, ...rodzaje]) => rodzaje.map((rodzaj) => ({ punkt, rodzaj })));

const [PRZEGUB, PION, POZIOM] = ['przegub', 'pretPionowy', 'pretPoziomy'] as const;

export const SCHEMATY_TARCZ: readonly SchematTarcz[] = [
  {
    odstepyPoziomoM: [1.5, 2, 3], odstepyPionowoM: [1.2, 1.3],
    tarcze: pelne([[0, 2], [1, 0], [2, 0], [2, 2]], [[2, 2], [3, 1], [3, 2]], [[2, 0], [3, 0], [3, 1]]),
    prety: [[[0, 0], [1, 0]]], podpory: podpory([[0, 2], PRZEGUB], [[0, 0], PRZEGUB]),
  },
  {
    odstepyPoziomoM: [3.5, 1, 3.3], odstepyPionowoM: [1.6, 1.1, 1.5],
    tarcze: pelne(prostokat([0, 2], [2, 3]), prostokat([0, 0], [1, 1]), prostokat([2, 0], [3, 1])),
    prety: [[[0, 1], [0, 2]], [[2, 1], [2, 2]], [[1, 1], [2, 2]], [[1, 0], [2, 1]], [[1, 0], [2, 0]]], podpory: podpory([[0, 1], POZIOM], [[0, 0], PION], [[2, 0], PION], [[3, 0], PION]),
  },
  {
    odstepyPoziomoM: [1, 1.3, 0.8, 1.6], odstepyPionowoM: [1, 4, 1, 1],
    tarcze: pelne(prostokat([1, 3], [4, 4], { dol: [2, 3] }), prostokat([0, 1], [1, 2]), prostokat([2, 1], [4, 2])),
    prety: [[[0, 2], [1, 3]], [[1, 2], [1, 3]], [[2, 2], [2, 3]], [[4, 2], [3, 3]], [[0, 1], [1, 0]], [[1, 1], [1, 0]], [[2, 1], [1, 0]], [[2, 1], [3, 0]], [[4, 1], [3, 0]]], podpory: podpory([[1, 0], PRZEGUB], [[3, 0], PRZEGUB]),
  },
  {
    odstepyPoziomoM: [2, 1.2, 3.5, 1.2], odstepyPionowoM: [1.1, 1.8, 1, 1.2],
    tarcze: pelne(prostokat([0, 3], [4, 4], { dol: [2] }), prostokat([0, 1], [1, 2]), prostokat([2, 1], [3, 2])),
    prety: [[[1, 2], [2, 3]], [[2, 2], [2, 3]], [[1, 1], [2, 1]], [[1, 1], [2, 0]], [[2, 1], [2, 0]], [[4, 3], [4, 0]]], podpory: podpory([[0, 1], PION], [[1, 1], PION], [[3, 1], PION], [[2, 0], PRZEGUB], [[4, 0], PRZEGUB]),
  },
  {
    odstepyPoziomoM: [1.1, 0.7, 1.5, 1.1, 2.1], odstepyPionowoM: [1.2, 1, 1.7, 1.6],
    tarcze: pelne([[0, 0], [3, 0], [3, 1], [2, 1], [1, 1], [1, 4], [0, 4]], prostokat([2, 2], [3, 3]), prostokat([4, 2], [5, 3])),
    prety: [[[1, 4], [3, 3]], [[1, 4], [4, 3]], [[3, 3], [4, 3]], [[3, 2], [4, 2]], [[2, 1], [2, 2]], [[3, 1], [3, 2]]], podpory: podpory([[0, 0], PION], [[5, 3], POZIOM], [[5, 2], PION]),
  },
  {
    odstepyPoziomoM: [1.9, 1, 1.6, 1.8], odstepyPionowoM: [1.7, 1.1, 2.5],
    tarcze: pelne(prostokat([0, 1], [1, 3]), [[1, 3], [3, 2], [3, 3]], prostokat([2, 0], [4, 1], { gora: [3] })),
    prety: [[[1, 1], [2, 1]], [[3, 1], [3, 2]]], podpory: podpory([[1, 1], PION], [[3, 2], POZIOM], [[4, 1], POZIOM], [[4, 0], PRZEGUB]),
  },
  {
    odstepyPoziomoM: [2.8, 1.6, 1], odstepyPionowoM: [2.2, 0.7, 2],
    tarcze: pelne([[0, 1], [1, 3], [0, 3]], [[0, 0], [1, 0], [0, 1]], prostokat([1, 2], [3, 3], { dol: [2] })),
    prety: [[[1, 0], [1, 2]]], podpory: podpory([[0, 0], POZIOM], [[3, 3], POZIOM], [[3, 2], POZIOM], [[2, 2], PION]),
  },
  {
    odstepyPoziomoM: [2, 3], odstepyPionowoM: [1.5, 0.8, 1.3, 2],
    tarcze: pretowe([[0, 0], [0, 3], [0, 4]], [[1, 1], [1, 3], [1, 4]], [[1, 3], [2, 2]]),
    prety: [[[0, 4], [1, 4]], [[0, 3], [1, 3]]], podpory: podpory([[0, 0], PRZEGUB], [[1, 1], PRZEGUB], [[2, 2], PION]),
  },
  {
    odstepyPoziomoM: [2.2, 2.2], odstepyPionowoM: [4, 1, 0.7],
    tarcze: pretowe([[0, 0], [0, 1], [0, 3]], [[1, 0], [1, 1], [1, 2], [1, 3]], [[2, 0], [2, 2], [2, 3]]),
    prety: [[[0, 3], [1, 3]], [[1, 3], [2, 3]], [[0, 1], [1, 2]], [[1, 1], [2, 2]]], podpory: podpory([[0, 0], POZIOM, PION], [[1, 0], POZIOM, PION], [[2, 0], PION]),
  },
  {
    odstepyPoziomoM: [0.6, 1, 1, 0.7, 0.6, 2], odstepyPionowoM: [1.5, 1.2, 1.5, 1, 1.5],
    tarcze: pelne(prostokat([3, 4], [6, 5]), prostokat([0, 2], [4, 3], { dol: [2, 3], gora: [3] }), prostokat([1, 0], [5, 1], { gora: [2, 3] })),
    prety: [[[3, 3], [3, 4]], [[2, 1], [2, 2]], [[3, 1], [3, 2]]], podpory: podpory([[6, 4], PRZEGUB], [[0, 2], PRZEGUB], [[5, 0], PRZEGUB]),
  },
  {
    odstepyPoziomoM: [3, 0.8, 0.8, 1.7, 1.7], odstepyPionowoM: [1.2, 1.6, 2.5],
    tarcze: pretowe([[0, 1], [0, 3], [1, 3]], [[1, 0], [1, 2], [1, 3]], [[1, 2], [4, 2]], [[2, 1], [3, 1], [4, 1], [5, 1]]),
    prety: [[[4, 1], [4, 2]]], podpory: podpory([[0, 1], POZIOM, PION], [[1, 0], PRZEGUB], [[3, 1], PION], [[5, 1], POZIOM, PION]),
  },
  {
    odstepyPoziomoM: [2.2, 2.2], odstepyPionowoM: [4, 0.8, 0.9],
    tarcze: pretowe([[0, 0], [0, 1], [0, 3]], [[1, 0], [1, 1], [1, 3]], [[2, 0], [2, 2], [2, 3]]),
    prety: [[[0, 3], [1, 3]], [[1, 3], [2, 3]], [[0, 1], [1, 3]], [[0, 1], [1, 1]], [[1, 1], [2, 2]]], podpory: podpory([[0, 0], PION], [[1, 0], PION], [[2, 0], POZIOM, PION]),
  },
  {
    odstepyPoziomoM: [1.8, 2.4], odstepyPionowoM: [1.5, 1, 1.5],
    tarcze: pelne([[0, 2], [1, 3], [0, 3]], prostokat([1, 2], [2, 3]), prostokat([0, 0], [2, 1], { gora: [1] })),
    prety: [[[0, 2], [1, 2]], [[0, 1], [0, 2]], [[1, 1], [1, 2]]], podpory: podpory([[0, 3], PION], [[0, 2], POZIOM], [[2, 0], PRZEGUB]),
  },
  {
    odstepyPoziomoM: [2.5, 1.5, 2.5], odstepyPionowoM: [1, 3.5],
    tarcze: pretowe([[0, 1], [0, 2]], [[0, 2], [1, 2]], [[1, 0], [1, 2], [2, 2]], [[2, 2], [3, 2], [3, 1]]),
    prety: [], podpory: podpory([[0, 1], POZIOM, PION], [[1, 0], PRZEGUB], [[3, 1], POZIOM, PION]),
  },
  {
    odstepyPoziomoM: [1.2, 1.4, 1.3, 1, 1, 2], odstepyPionowoM: [2.8, 1.7],
    tarcze: pretowe([[0, 0], [1, 2], [2, 2]], [[2, 2], [3, 2], [4, 0]], [[3, 2], [5, 2]], [[5, 2], [5, 1], [6, 1]]),
    prety: [], podpory: podpory([[0, 0], PRZEGUB], [[4, 0], PRZEGUB], [[6, 1], PRZEGUB]),
  },
  {
    odstepyPoziomoM: [1.6, 1.4, 1.6, 1.9], odstepyPionowoM: [1.2, 1.4, 0.4, 1.1, 1.5],
    tarcze: pelne([[0, 0], [2, 0], [1, 1], [0, 2]], prostokat([2, 1], [4, 3], { gora: [3] }), prostokat([3, 4], [4, 5])),
    prety: [[[1, 1], [2, 3]], [[2, 0], [2, 1]], [[2, 3], [3, 4]], [[3, 3], [3, 4]], [[4, 3], [4, 4]]], podpory: podpory([[0, 2], POZIOM], [[2, 0], POZIOM], [[4, 1], POZIOM, PION]),
  },
];

const suma = (odstepy: readonly number[], ile: number): number => odstepy.slice(0, ile).reduce((s, v) => s + v, 0);

export function obciazenieStartowe({ tarcze, odstepyPoziomoM, odstepyPionowoM }: SchematTarcz): ObciazenieTarczy[] {
  const naTarczy = (tarcza: number, sila: { PkN: number; katStopnie: number }): ObciazenieTarczy => {
    const { obrys } = wymagane(tarcze[tarcza], `tarcza ${tarcza + 1}`);
    const najwyzej = Math.max(...obrys.map(([, y]) => y));
    const naGorze = obrys.flatMap(([x, y]) => (y === najwyzej ? [suma(odstepyPoziomoM, x)] : []));
    const skrajny = Math.max(...naGorze);
    const drugi = Math.max(...naGorze.filter((x) => x < skrajny));

    return { rodzaj: 'sila', tarcza, xM: Number.isFinite(drugi) ? (skrajny + drugi) / 2 : skrajny, yM: suma(odstepyPionowoM, najwyzej), ...sila };
  };

  return [naTarczy(0, { PkN: 10, katStopnie: -90 }), naTarczy(tarcze.length - 1, { PkN: 6, katStopnie: 0 })];
}

import { describe, expect, it } from 'vitest';

import type { Projekt } from '../src/index.ts';

import { obejdzSilnik, type WolneFunkcje } from './caly-silnik.ts';
import { losowyUklad } from './losowe-podpory.ts';
import { losowyProjekt } from './losowy-projekt.ts';

const kolejne = (od: number, ile: number): number[] => Array.from({ length: ile }, (_, i) => od + i);

function ilePoliczonych(ziarna: readonly number[], losuj: (ziarno: number) => Projekt, wolne: (ziarno: number) => WolneFunkcje): number {
  return ziarna.filter((ziarno) => {
    const { usterki, policzony } = obejdzSilnik(losuj(ziarno), wolne(ziarno));

    expect(usterki, `ziarno ${ziarno}`).toEqual([]);

    return policzony;
  }).length;
}

const UKLADOW_W_PLIKU = 10;

const UKLADOW_W_TESCIE = 5;

export function losoweUkladyWCalymSilniku(poczatek: number): void {
  describe('losowe układy z każdym rodzajem podpory i przegubu', () => {
    let policzone = 0;

    it.each([poczatek, poczatek + UKLADOW_W_TESCIE])('cały silnik od ziarna %i: żadnego wyjątku i żadnej pustej liczby', (od) => {
      policzone += ilePoliczonych(kolejne(od, UKLADOW_W_TESCIE), losowyUklad, (ziarno) => ({ uniesie: ziarno % 4 === 0, dobor: ziarno % 10 === 0, pekniecie: true }));
    });

    it('więcej niż co czwarty układ daje się policzyć', () => {
      expect(policzone).toBeGreaterThan(UKLADOW_W_PLIKU / 4);
    });
  });
}

export interface LosoweProjekty {
  readonly co: string;
  readonly wolne: WolneFunkcje;
  readonly od: number;
  readonly ile: number;
  readonly porcja: number;
}

export function losoweProjektyWCalymSilniku({ co, wolne, od, ile, porcja }: LosoweProjekty): void {
  describe(`losowe projekty, ${co}: żadnego wyjątku i żadnej pustej liczby`, () => {
    let razem = 0;

    it.each(kolejne(0, Math.ceil(ile / porcja)).map((nr) => od + nr * porcja))('od ziarna %i', (ziarno) => {
      razem += ilePoliczonych(kolejne(ziarno, Math.min(porcja, od + ile - ziarno)), (z) => losowyProjekt(z, z % 2 === 0), () => wolne);
    });

    it('większość projektów daje się policzyć', () => {
      expect(razem).toBeGreaterThan(ile / 2);
    });
  });
}

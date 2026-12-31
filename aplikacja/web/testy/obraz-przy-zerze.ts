import { expect, it } from 'vitest';
import { PRZYKLADY, zbudujModel, type Projekt } from '@strzemie/silnik';
import { policzPomylki } from '../src/pomylka/licz.ts';
import { odCiezaruWlasnego, type ObrazBelki } from '../src/pomylka/przy-zerze.ts';
import { utworzWspolnyPokaz } from '../src/pomylka/wspolny-pokaz.ts';
import { odcinek } from './badane-belki.ts';

export function obrazPrzyZerze(projekt: Projekt): ObrazBelki {
  const badana = odcinek(projekt);

  return odCiezaruWlasnego(zbudujModel(projekt), utworzWspolnyPokaz([badana], [badana]).belki[0].odcinki[0]!.pokaz.proba);
}

const obciazona = (projekt: Projekt, razy: number): Projekt => ({ ...projekt, obciazenia: projekt.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: razy * o.q1, q2: razy * o.q2 } : o.rodzaj === 'sila' ? { ...o, P: razy * o.P } : o)) });

export const najwieksza = (t: ArrayLike<number>): number => Array.from(t).reduce((naj, v) => Math.max(naj, Math.abs(v)), 0);

const najwiekszaRoznica = (a: ArrayLike<number>, b: ArrayLike<number>): number => najwieksza(Array.from(a, (v, i) => v - b[i]!));

export const zPomylkami = (projekt: Projekt): Projekt[] => [projekt, ...policzPomylki(projekt).flatMap((q) => (q.ok ? [q.projekt] : []))];

const ZGINANE = PRZYKLADY.filter((p) => p.id !== 'B3' && p.id !== 'B6');

export const W_PIERWSZEJ_POLOWIE = ZGINANE.length / 2;

export function obrazNieZalezyOdObciazen(ktore: (nr: number) => boolean): void {
  it.each(ZGINANE.filter((_, nr) => ktore(nr)).map((p) => [p.id, p.projekt] as const))('%s: obraz nie zależy od obciążeń z projektu, także z pomyłką', (_, projekt) => {
    for (const p of zPomylkami(projekt)) {
      const [zwykla, ciezsza] = [obrazPrzyZerze(p), obrazPrzyZerze(obciazona(p, 1.2))];

      expect(najwiekszaRoznica(ciezsza.pola.ugiecie, zwykla.pola.ugiecie)).toBeLessThan(1e-9);
      expect(najwiekszaRoznica(ciezsza.pola.rysa, zwykla.pola.rysa)).toBeLessThan(1e-9);
    }
  });
}

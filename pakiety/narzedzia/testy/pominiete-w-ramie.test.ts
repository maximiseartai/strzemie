import type { PolaJson } from '@strzemie/edycja/json';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { slupStartowy } from '@strzemie/edycja/slup';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { rola } from '@strzemie/edycja/uklad';
import { zUklad, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { rachunekStopy } from '../src/rodzaje/stopa.ts';
import { rachunekPreta } from '../src/rodzaje/uklad.ts';
import { werdykt } from '../src/wspolne.ts';

const RAMA = zbudujZaczatek('rama');

const dolozone = (u: Uklad, obciazenie: PolaJson): Uklad => zUklad.parse({ ...u, obciazenia: [...u.obciazenia, { id: 'n', przypadek: u.przypadki.at(-1)?.id, ...obciazenie }] });

const ocena = (u: Uklad, id: string) => werdykt(rachunekPreta(u, id));

const pierwszy = (ktory: 'slup' | 'rygiel'): Uklad['prety'][number] => {
  const p = RAMA.prety.find((q) => rola(RAMA, q) === ktory);

  if (!p) throw new Error(`Rama nie ma pręta w roli ${ktory}.`);

  return p;
};

const [SLUP, RYGIEL] = [pierwszy('slup'), pierwszy('rygiel')];

const ELEMENTY = [['słup', SLUP.id], ['rygiel', RYGIEL.id]] as const;

describe.each(ELEMENTY)('rama płaska, %s', (_, id) => {
  it('bez obciążenia w poprzek ma liczby', () => {
    expect(ocena(RAMA, id).niePoliczono).toEqual([]);
    expect(ocena(RAMA, id).decyduje).not.toBeNull();
  });

  it.each([
    ['siła w bok', { rodzaj: 'sila', prety: [SLUP.id], x: 1, P: 5000, kat: 90 }], ['skręcanie', { rodzaj: 'skrecajacy', prety: [RYGIEL.id], x: 1, T: 5000 }], ['moment w bok w węźle', { rodzaj: 'momentWezla', wezel: SLUP.do, M: 5000, kat: 90 }],
    ['strop na mimośrodzie', { rodzaj: 'liniowe', prety: [RYGIEL.id], x1: 0, x2: 3, q1: 50, q2: 50, mimosrod: 500 }],
  ])('%s dochodzi do rachunku: ocena jest podana, nic nie zostaje niepoliczone, a duża siła jej nie spełnia', (__, obciazenie) => {
    const w = ocena(dolozone(RAMA, obciazenie), id);

    expect(w.niePoliczono).toEqual([]);
    expect(w.spelnione).not.toBeNull();
    expect(w.decyduje).not.toEqual(ocena(RAMA, id).decyduje);
  });
});

describe('rama z projektu', () => {
  const projekt = zbudujZaczatek('projekt');
  const przypadek = projekt.przypadki.at(-1)?.id ?? '';
  const zObciazeniem = (o: Uklad['obciazenia'][number]): Uklad => ({ ...projekt, obciazenia: [...projekt.obciazenia, o] });
  const zPojazdem = (dx: number): Uklad => zUklad.parse(zObciazeniem({ id: 'auto', przypadek, rodzaj: 'pojazd', przejazd: false, prety: ['DE'], x: 1, osie: [{ dx: 0, P: 10 }, { dx, P: 1 }] }));
  const niewpisywalna = zObciazeniem({ id: 'sila', przypadek, rodzaj: 'sila', prety: ['DE'], x: 99, P: 10 });

  it.each([['rygiel', (u: Uklad) => rachunekPreta(u, 'DE')], ['słup', (u: Uklad) => rachunekPreta(u, 'BE')], ['stopa', (u: Uklad) => rachunekStopy(zeStopaRamy(u, 'B'), 'B')]] as const)('%s: oś pojazdu poza prętem niczego nie zostawia bez rachunku, a gdy rachunek coś jednak pominie, element ma liczby bez „spełniony”', (_, licz) => {
    const [caly, bezOsi, pominieta] = [licz(zPojazdem(1)), licz(zPojazdem(20)), licz(niewpisywalna)];

    expect([caly.niesprawdzone, bezOsi.niesprawdzone]).toEqual([[], []]);
    expect(zUklad.safeParse(niewpisywalna).success).toBe(false);
    expect(pominieta.sprawdzenia.map((s) => s.id)).toEqual(caly.sprawdzenia.map((s) => s.id));
    expect(pominieta.bledy).toEqual([]);
    expect(werdykt(pominieta).niesprawdzone.join(' ')).toContain('nie jest liczona');
    expect(werdykt(pominieta).spelnione).not.toBe(true);
  });
});

describe('słup skręcany', () => {
  const slup = slupStartowy();
  const [pret] = slup.prety;
  const skrecany = (T: number) => ocena(dolozone(slup, { rodzaj: 'skrecajacy', prety: [pret?.id], x: 1.5, T }), pret?.id ?? '');

  it('mały moment przenosi, a duży nie, i warunek jest nazwany', () => {
    expect(skrecany(5).spelnione).toBe(true);

    for (const T of [20, 500, 1e6]) {
      const w = skrecany(T);

      expect(w.spelnione, String(T)).toBe(false);
      expect(w.przekroczone.map((q) => q.zrodlo)).toContain('skrecanieSlupa');
    }
  });
});

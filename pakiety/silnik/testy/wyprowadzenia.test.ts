import { describe, expect, it } from 'vitest';
import { losowe } from './pomoc.ts';
import { przekrojKlockow, ramkaKlocka, wyboczenieKlockow, wyprowadzenieEulera, wyprowadzenieMomentuStatycznego, type Klocek, type KsztaltKlocka } from '../src/index.ts';

const klocek = (ksztalt: KsztaltKlocka): Klocek => ({ id: 'a', ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety: false });

describe('σ_kr(λ) ze wzoru Eulera', () => {
  it('każdy wiersz daje to samo naprężenie, na losowych prostokątach i prętach', () => {
    const r = losowe(11);

    for (let i = 0; i < 100; i++) {
      const p = przekrojKlockow([klocek({ rodzaj: 'prostokat', b: r.miedzy(20, 200), h: r.miedzy(20, 200) })])!;
      const dane = { L: r.miedzy(0.5, 6), mi: [r.miedzy(0.5, 2), r.miedzy(0.5, 2)] as const, E: r.miedzy(5, 220), RH: 200, Re: 235 };
      const [sila, ...naprezenia] = wyprowadzenieEulera(p, dane, wyboczenieKlockow(p, dane));
      const euler = (10 * sila!.wynik) / (p.A / 100);

      expect(naprezenia.map((k) => k.wynik / euler)).toEqual([1, 1, 1].map((v) => expect.closeTo(v, 9)));
    }
  });

  it('dwa razy smuklejszy pręt ma cztery razy mniejsze naprężenie, a krępy dostaje zastrzeżenie', () => {
    const p = przekrojKlockow([klocek({ rodzaj: 'kolo', d: 40 })])!;
    const przy = (L: number) => wyprowadzenieEulera(p, { E: 210 }, wyboczenieKlockow(p, { L, mi: [1, 1], E: 210, RH: 200, Re: 235 })).at(-1)!;

    expect(przy(2).wynik / przy(4).wynik).toBeCloseTo(4, 9);
    expect(przy(4).opis).not.toContain('obowiązuje już prosta');
    expect(przy(0.3).opis).toContain('obowiązuje już prosta');
  });
});

describe('moment statyczny z definicji', () => {
  it.each([
    ['ćwierćkole: R³/3', { rodzaj: 'cwiercKole', r: 60 }, 72], ['półkole: 2R³/3', { rodzaj: 'polkole', r: 60 }, 144],
    ['prostokąt: bh²/2', { rodzaj: 'prostokat', b: 40, h: 60 }, 72], ['trójkąt: bh²/6', { rodzaj: 'trojkat', b: 40, h: 60, wierzcholek: 10 }, 24],
  ] satisfies [string, KsztaltKlocka, number][])('%s', (_, ksztalt, S) => {
    const kroki = wyprowadzenieMomentuStatycznego(ksztalt)!;
    const p = przekrojKlockow([klocek(ksztalt)])!;
    const srodekNadPodstawaCm = (p.y - ramkaKlocka(klocek(ksztalt)).y0) / 10;

    expect(kroki.slice(0, -1).map((k) => k.wynik)).toEqual(kroki.slice(0, -1).map(() => expect.closeTo(S, 9)));
    expect(kroki.at(-1)!.wynik).toBeCloseTo(srodekNadPodstawaCm, 9);
    expect((srodekNadPodstawaCm * p.A) / 100).toBeCloseTo(S, 6);
  });

  it('kształt bez prostej całki nie udaje, że ją ma', () => {
    expect(wyprowadzenieMomentuStatycznego({ rodzaj: 'kolo', d: 40 })).toBeNull();
  });
});

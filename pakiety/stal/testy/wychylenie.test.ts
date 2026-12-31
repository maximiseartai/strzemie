import { describe, expect, it } from 'vitest';
import { krzywaWyboczeniaWBok, przekrojDwuteowy, wychyleniePasa } from '../src/index.ts';

const IPE_300 = { przekroj: przekrojDwuteowy('IPE 300')!, gatunek: 'S235' } as const;

const krzywa = (nazwa: string, gatunek: 'S235' | 'S355' | 'S460' = 'S235') => krzywaWyboczeniaWBok(przekrojDwuteowy(nazwa)!, gatunek);

const przy = (mnoznik: number, odcinekM: readonly [number, number] = [0, 6]) => wychyleniePasa(IPE_300, { mnoznik, odcinekM });

describe('wychylenie górnego pasa', () => {
  it('krzywe z tablicy 6.2 dla wyboczenia w bok', () => {
    expect([krzywa('IPE 300'), krzywa('IPE 300', 'S355'), krzywa('IPE 300', 'S460')]).toEqual(['b', 'b', 'a0']);
    expect([krzywa('HEB 200'), krzywa('HEA 200', 'S460'), krzywa('HEB 600')]).toEqual(['c', 'a', 'b']);
  });

  it('wstępny łuk to połowa e₀ z tablicy 5.1, a obciążenie powiększa go według wzoru na drugi rząd', () => {
    expect(przy(2)).toEqual({ rodzaj: 'stoi', lukMm: 12, wBokMm: 12 });
    const e0 = 6000 / 250 / 2;

    for (const eta of [0.1, 0.5, 0.9]) expect(przy(1 / eta)).toMatchObject({ wBokMm: expect.closeTo((e0 * eta) / (1 - eta), 9) });
    expect(przy(2, [1.5, 6])).toMatchObject({ lukMm: expect.closeTo(9, 9) });
  });

  it('od momentu krytycznego nie ma już położenia, w którym belka by stanęła', () => {
    expect(przy(1)).toEqual({ rodzaj: 'ucieka', lukMm: 12 });
    expect(przy(0.76)).toEqual({ rodzaj: 'ucieka', lukMm: 12 });
  });
});

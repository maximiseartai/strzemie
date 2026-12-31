import { describe, expect, it } from 'vitest';
import { rozdzielKrycie } from '../src/ui/kolor.ts';

describe('kolor i jego krycie, bo SVG poza przeglądarką nie zna koloru z przezroczystością', () => {
  it.each([
    ['oklab(0.35 -0.06 -0.04 / 0.15)', { kolor: 'oklab(0.35 -0.06 -0.04)', krycie: 0.15 }],
    ['color(srgb 0.1 0.2 0.3 / 5%)', { kolor: 'color(srgb 0.1 0.2 0.3)', krycie: 0.05 }],
    ['rgba(0, 0, 0, 0)', { kolor: 'rgb(0, 0, 0)', krycie: 0 }],
    ['rgb(10, 20, 30)', { kolor: 'rgb(10, 20, 30)', krycie: 1 }],
    ['oklab(0.35 -0.06 -0.04)', { kolor: 'oklab(0.35 -0.06 -0.04)', krycie: 1 }],
    ['none', { kolor: 'none', krycie: 1 }],
    ['url("https://strona/#kreski")', { kolor: 'url("https://strona/#kreski")', krycie: 1 }],
  ])('%s', (kolor, wynik) => { expect(rozdzielKrycie(kolor)).toEqual(wynik); });
});

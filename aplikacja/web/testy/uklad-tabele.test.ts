import { describe, expect, it } from 'vitest';
import { stanTeraz, type Uklad } from '@strzemie/uklady';
import { losowaRama } from '../../../pakiety/uklady/testy/losowa-rama.ts';
import { obwiednie } from '../src/uklad/obwiednia.ts';
import { tabeleDoSchowka, tabeleKonstrukcji, type TabelaKonstrukcji } from '../src/uklad/tabele.ts';
import { jestObliczona, widziany, wynikRamy, type Obliczona } from '../src/uklad/wynik.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

function obliczona(u: Uklad): Obliczona {
  const w = widziany(u, wynikRamy(u), u.obwiednia ? 'obwiednia' : 'razem', u.obwiednia ? obwiednie(u, 'sgn') : null);

  if (!jestObliczona(w)) throw new Error('Konstrukcja się nie policzyła.');

  return w;
}

const tabele = (u: Uklad): TabelaKonstrukcji[] => tabeleKonstrukcji(u, obliczona(u));

const tabela = (t: readonly TabelaKonstrukcji[], nazwa: string): TabelaKonstrukcji => t.find((q) => q.nazwa === nazwa)!;

const kolumna = (t: TabelaKonstrukcji, naglowek: string): number[] => {
  const i = t.kolumny.findIndex((k) => k.naglowek === naglowek);

  return t.wiersze.map((w) => w.wartosci[i]!);
};

const suma = (v: readonly number[]): number => v.reduce((s, q) => s + q, 0);

const naglowki = (t: TabelaKonstrukcji): string[] => t.kolumny.map((k) => k.naglowek);

describe('tabele wyników konstrukcji', () => {
  it('rama 6 × 4 m, śnieg 20 kN/m i wiatr 3 kN/m na jednym słupie: reakcje poziome równoważą 12 kN', () => {
    const t = tabele(zbudujZaczatek('rama'));

    expect(t.map((q) => q.nazwa)).toEqual(['Siły w prętach', 'Reakcje podpór', 'Przemieszczenia węzłów', 'Ugięcia przęseł']);
    expect(suma(kolumna(tabela(t, 'Reakcje podpór'), 'H w prawo'))).toBeCloseTo(-3 * 4, 6);
    expect(suma(kolumna(tabela(t, 'Reakcje podpór'), 'V w górę'))).toBeGreaterThan(20 * 6);
  });

  it('w węźle C siły słupa i rygla są w równowadze, a N, V i M mają swoje kolumny', () => {
    const sily = tabela(tabele(zbudujZaczatek('rama')), 'Siły w prętach');

    expect(naglowki(sily)).toEqual(['x', 'N', 'V', 'M']);

    const wC = (nazwa: string) => sily.wiersze.find((w) => w.nazwa === nazwa && w.miejsce === 'C')!.wartosci;
    const [slup, rygiel] = [wC('Słup AC'), wC('Rygiel CD')];

    expect(slup[1]).toBeCloseTo(-rygiel[2]!, 6);
    expect(slup[2]).toBeCloseTo(rygiel[1]!, 6);
    expect(slup[3]).toBeCloseTo(rygiel[3]!, 6);
  });

  it('kratownica ma po jednym wierszu na pręt i samą siłę podłużną', () => {
    const u = zbudujZaczatek('kratownica');
    const t = tabele(u);

    expect(t.map((q) => q.nazwa)).not.toContain('Ugięcia przęseł');
    expect(naglowki(tabela(t, 'Siły w prętach'))).toEqual(['N']);
    expect(tabela(t, 'Siły w prętach').wiersze).toHaveLength(u.prety.length);
    expect(naglowki(tabela(t, 'Reakcje podpór'))).not.toContain('M z zegarem');
  });

  it('ruszt nie ma kolumn, w których wszędzie byłoby zero', () => {
    const t = tabele(zbudujZaczatek('ruszt'));

    expect(naglowki(tabela(t, 'Siły w prętach'))).not.toContain('V w bok');
    expect(naglowki(tabela(t, 'Przemieszczenia węzłów'))).toContain('w dół');
    expect(naglowki(tabela(t, 'Przemieszczenia węzłów'))).not.toContain('w prawo');
  });

  it('obwiednia obejmuje każdy schemat stały, a przemieszczenia są z kombinacji charakterystycznej', () => {
    for (let ziarno = 1; ziarno <= 6; ziarno++) {
      const u = losowaRama(ziarno, {});
      const w = obliczona(u);
      const t = tabeleKonstrukcji(u, w);
      const ruchy = tabela(t, 'Przemieszczenia węzłów');

      expect(tabela(t, 'Siły w prętach').skad).toBe('z kombinacji obliczeniowych');
      expect(ruchy.skad).toBe('z kombinacji charakterystycznej');

      for (const { wartosci } of [...ruchy.wiersze, ...tabela(t, 'Reakcje podpór').wiersze]) {
        for (let i = 0; i < wartosci.length; i += 2) expect(wartosci[i]!).toBeLessThanOrEqual(wartosci[i + 1]! + 1e-9);
      }
    }
  });

  it('do arkusza idą te same liczby, z przecinkiem, zwykłym minusem i równą liczbą kolumn', () => {
    const u = zbudujZaczatek('rama');
    const t = tabele(u);
    const kartki = tabeleDoSchowka(t).split('\n\n').map((k) => k.split('\n'));

    expect(kartki).toHaveLength(t.length);

    kartki.forEach(([tytul, naglowek, ...wiersze], i) => {
      expect(tytul).toBe([t[i]?.nazwa, t[i]?.skad].filter(Boolean).join(', '));
      expect(wiersze).toHaveLength(t[i]!.wiersze.length);

      for (const w of wiersze) expect(w.split('\t')).toHaveLength(naglowek!.split('\t').length);
    });

    expect(tabeleDoSchowka(t)).not.toMatch(/[\u2212\u202f]/);
    expect(stanTeraz(obliczona(u).policzony).ruch.length).toBe(6 * u.wezly.length);
  });
});

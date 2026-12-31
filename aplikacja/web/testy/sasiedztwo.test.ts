import { describe, expect, it, vi } from 'vitest';
import { razNa } from '@strzemie/edycja/raz';
import { LICZB_NA_ODCINEK, sasiedztwo, zajeteMiejsca, type Obszar } from '../src/ui/sasiedztwo.ts';
import { skrzyzowania, wezel, wWezle } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { ziarnem } from './kamera-wlasnosci.ts';

const zachodza = (a: Obszar, b: Obszar): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const ROZRZUTY = [{ na: 800, odcinek: 40 }, { na: 800, odcinek: 700 }, { na: 40_000, odcinek: 9000 }, { na: 0.5, odcinek: 0.1 }] as const;

const pole = (los: () => number, na: number): Obszar => {
  const [x0, y0] = [(los() * 1.4 - 0.2) * na, (los() * 1.4 - 0.2) * na];

  return { x0, x1: x0 + los() * 90, y0, y1: y0 + los() * 20 };
};

describe('szukanie obok daje to samo co przegląd wszystkiego', () => {
  it.each(ROZRZUTY)('odcinki rozrzucone na $na px, długie do $odcinek px', ({ na, odcinek }) => {
    const los = ziarnem(na + odcinek);

    const odcinki = Float64Array.from(Array.from({ length: 600 }, (_, i) => {
      const [x, y] = [los() * na, los() * na];

      return [x, y, i % 7 === 0 ? x : x + (los() - 0.5) * odcinek, i % 5 === 0 ? y : y + (los() - 0.5) * odcinek];
    }).flat());

    const obszar = (nr: number): Obszar => {
      const [ax, ay, bx, by] = odcinki.subarray(nr * LICZB_NA_ODCINEK, (nr + 1) * LICZB_NA_ODCINEK);

      return { x0: Math.min(ax!, bx!), x1: Math.max(ax!, bx!), y0: Math.min(ay!, by!), y1: Math.max(ay!, by!) };
    };

    const obok = sasiedztwo(odcinki);

    for (let i = 0; i < 400; i++) {
      const pytane = pole(los, na);
      const znalezione: number[] = [];

      obok.obok(pytane, (nr) => {
        znalezione.push(nr);

        return false;
      });
      expect(new Set(znalezione).size, 'każdy odcinek najwyżej raz').toBe(znalezione.length);
      const naprawde = Array.from({ length: 600 }, (_, nr) => nr).filter((nr) => zachodza(obszar(nr), pytane));
      expect(naprawde.filter((nr) => !znalezione.includes(nr))).toEqual([]);
    }
  });

  it.each([1, 300, 90_000])('zajęte miejsca na rysunku szerokim na %i px', (na) => {
    const los = ziarnem(na);
    const [miejsca, wszystkie] = [zajeteMiejsca(), [] as Obszar[]];

    for (let i = 0; i < 500; i++) {
      const nowe = pole(los, na);
      expect(miejsca.wolne(nowe)).toBe(!wszystkie.some((z) => zachodza(z, nowe)));

      if (i % 2 === 0) continue;
      miejsca.zajmij(nowe);
      wszystkie.push(nowe);
    }
  });

  it('bez odcinków nikogo nie ma obok', () => {
    expect(sasiedztwo(new Float64Array()).obok({ x0: 0, x1: 1, y0: 0, y1: 1 }, () => true)).toBe(false);
  });
});

describe('to, co nie zależy od kamery, liczy się raz', () => {
  it('ten sam klucz nie liczy drugi raz, a nowy liczy', () => {
    const policz = vi.fn((lista: readonly number[]) => lista.length);
    const raz = razNa(policz);
    const lista = [1, 2];

    expect([raz(lista), raz(lista), raz([1])]).toEqual([2, 2, 1]);
    expect(policz).toHaveBeenCalledTimes(2);
  });

  it('przy kilku kluczach liczy raz na ich zestaw i pamięta kilka ostatnich', () => {
    const policz = vi.fn((a: readonly number[], b: readonly number[], co: string) => `${a.length}${b.length}${co}`);
    const raz = razNa(policz);
    const [a, b] = [[1], [1, 2]];

    expect([raz(a, b, 'M'), raz(a, b, 'M'), raz(a, b, 'V'), raz(b, a, 'M')]).toEqual(['12M', '12M', '12V', '21M']);
    expect(policz).toHaveBeenCalledTimes(3);

    for (let i = 0; i < 20; i++) raz(a, b, `inny ${i}`);
    raz(a, b, 'inny 19');
    expect(policz).toHaveBeenCalledTimes(23);
    raz(a, b, 'M');
    expect(policz).toHaveBeenCalledTimes(24);
  });

  it('skrzyżowania i pręty węzła zostają, dopóki konstrukcja się nie zmieni', () => {
    const u = zbudujZaczatek('ruszt');
    const samoObciazenie = { ...u, obciazenia: [] };

    expect(skrzyzowania(samoObciazenie)).toBe(skrzyzowania(u));
    expect(wWezle(samoObciazenie, 'A')).toBe(wWezle(u, 'A'));
    const przesuniety = { ...u, wezly: u.wezly.map((w) => (w.id === 'A' ? { ...w, x: w.x - 1 } : w)) };
    expect(wezel(przesuniety, 'A').x).toBe(wezel(u, 'A').x - 1);
    expect(skrzyzowania(przesuniety)).not.toBe(skrzyzowania(u));
  });
});

import type { PolaJson } from '@strzemie/edycja/json';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { dodajPret, dodajRozlozone, pustyUklad } from '@strzemie/edycja/uklad';
import type { Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { rozmowa } from './pomoc.ts';

const L = 4;

const Q = 10;

const wspornik = (kierunek: 'dol' | 'glab', obrot = 0): Uklad => {
  const { u } = dodajPret(pustyUklad(), { x: 0, y: 0, z: 0 }, { x: L, y: 0, z: 0 });
  const zPodpora = ustawPodpore({ ...u, prety: u.prety.map((p) => ({ ...p, ...(obrot !== 0 && { obrot }) })) }, new Set(['A']), { rodzaj: 'utwierdzenie', kat: 0, wBok: true });

  const { ruchy, ...przestrzenny } = dodajRozlozone(zPodpora, 'AB', Q, kierunek).u;

  return obrot === 0 && ruchy ? { ...przestrzenny, ruchy } : przestrzenny;
};

const najwiekszy = async (u: Uklad, co: string, pytanie: PolaJson = { o: 'sily' }): Promise<number> => {
  const { liczby = [] } = await rozmowa(u).wolaj('policz', { pytanie });

  return Math.max(0, ...liczby.filter((l) => [`${co} najmniejsze`, `${co} największe`].some((poczatek) => l.co.startsWith(poczatek))).map((l) => Math.abs(l.wartosc)));
};

describe('siły w bok w pręcie, którego węzły leżą w jednej płaszczyźnie', () => {
  it('wspornik obciążony w bok ma u agenta qL²/2 w bok i qL poprzecznej', async () => {
    const u = wspornik('glab');
    expect(await najwiekszy(u, 'M w bok')).toBeCloseTo((Q * L ** 2) / 2, 6);
    expect(await najwiekszy(u, 'V w bok')).toBeCloseTo(Q * L, 6);
    expect(await najwiekszy(u, 'M')).toBeLessThan(1e-6);
  });
  it('przekrój obrócony o 30° dzieli moment od obciążenia w dół na oba kierunki', async () => {
    const u = wspornik('dol', 30);
    const M = (Q * L ** 2) / 2;
    expect(await najwiekszy(u, 'M w bok')).toBeCloseTo(M * Math.sin(Math.PI / 6), 1);
  });
  it('płaska rama nie dostaje zerowych sił w bok ani skręcania', async () => {
    const { liczby = [] } = await rozmowa(wspornik('dol')).wolaj('policz', { pytanie: { o: 'sily' } });
    expect(new Set(liczby.map((l) => l.co.split(' ')[0]))).toEqual(new Set(['M', 'V', 'N']));
    expect(liczby.some((l) => /w bok|skręcający/.test(l.co))).toBe(false);
  });
});

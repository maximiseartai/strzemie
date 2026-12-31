import {
  DO_UGIEC, ramaWKombinacjach, ruchWezla, skrajneUgiecie, ugieciePrzesla, zakresRuchuWezla, type RamaWKombinacjach, type Ruch, type StanUzytkowania, type Ugiecie, type Uklad,
} from '@strzemie/uklady';
import { liczba, zJednostka, type Wielkosc } from './format.ts';
import { jestPlaska, jestPrzegubem, jestZelbetowy, pret as konkretny } from './uklad.ts';
import type { RamaNaEkranie } from './obwiednia.ts';

export const Z_KOMBINACJI_UZYTKOWANIA: Record<StanUzytkowania, string> = { charakterystyczna: 'z kombinacji charakterystycznej', quasiStala: 'z kombinacji prawie stałej' };

export interface WierszRuchu {
  nazwa: string;
  wartosc: string;
}

const STRONY = [['w prawo', 'w lewo'], ['w górę', 'w dół'], ['ku sobie', 'w głąb']] as const;

export function strona(kierunek: Ugiecie['kierunek']): string {
  const naj = kierunek.reduce((a, v, k) => (Math.abs(v) > Math.abs(kierunek[a]!) + 1e-6 ? k : a), 0);

  return STRONY[naj]![kierunek[naj]! > 0 ? 0 : 1];
}

const zapisZero = (v: number, w: Wielkosc): boolean => liczba(Math.abs(v), w) === liczba(0, w);

const wKombinacjach = (u: Uklad): RamaWKombinacjach | null => {
  const r = ramaWKombinacjach(u);

  return r.ok ? r : null;
};

export const stanUgiec = ({ obwiednia }: RamaNaEkranie): StanUzytkowania | null => (obwiednia ? DO_UGIEC[obwiednia.stan] : null);

export function ugieciePreta(u: Uklad, w: RamaNaEkranie, pret: string): WierszRuchu | null {
  const stan = stanUgiec(w);
  const r = stan && wKombinacjach(u);

  if (stan && !r) return null;
  const { mm, kierunek } = stan && r ? skrajneUgiecie(r, stan, pret) : ugieciePrzesla(w.policzony, w.teraz, pret);

  return {
    nazwa: jestZelbetowy(u, konkretny(u, pret)) ? 'Ugięcie bez rys' : 'Ugięcie',
    wartosc: `${zJednostka(mm, 'ugiecie')}${zapisZero(mm, 'ugiecie') ? '' : ` ${strona(kierunek)}`}`,
  };
}

interface Skladowa {
  co: Ruch;
  znak: 1 | -1;
  dodatnia: string;
  ujemna: string;
  wielkosc: 'ugiecie' | 'obrot';
}

const SKLADOWE: Record<'x' | 'y' | 'z' | 'wokolZ', Skladowa> = {
  x: { co: 'x', znak: 1, dodatnia: 'Przesunięcie w prawo', ujemna: 'Przesunięcie w lewo', wielkosc: 'ugiecie' },
  y: { co: 'y', znak: -1, dodatnia: 'Przesunięcie w dół', ujemna: 'Przesunięcie w górę', wielkosc: 'ugiecie' },
  z: { co: 'z', znak: -1, dodatnia: 'Przesunięcie w głąb', ujemna: 'Przesunięcie ku sobie', wielkosc: 'ugiecie' },
  wokolZ: { co: 'wokolZ', znak: -1, dodatnia: 'Obrót zgodnie z zegarem', ujemna: 'Obrót przeciwnie do zegara', wielkosc: 'obrot' },
};

export function ruchyWezla(u: Uklad, w: RamaNaEkranie, wezel: string): WierszRuchu[] {
  const plaska = jestPlaska(u);
  const skladowe = [SKLADOWE.x, SKLADOWE.y, ...(plaska ? [] : [SKLADOWE.z]), ...(plaska && !jestPrzegubem(u, wezel) ? [SKLADOWE.wokolZ] : [])];
  const stan = stanUgiec(w);
  const r = stan && wKombinacjach(u);

  if (stan && !r) return [];
  const { przesuniecie: [x, y, z], obrot: [, , wokolZ] } = ruchWezla(w.teraz, w.policzony.model.numerWezla.get(wezel)!);
  const teraz: Partial<Record<Ruch, number>> = { x, y, z, wokolZ };

  return skladowe.flatMap(({ co, znak, dodatnia, ujemna, wielkosc }): WierszRuchu[] => {
    if (!stan || !r) {
      const v = znak * teraz[co]!;

      return zapisZero(v, wielkosc) ? [] : [{ nazwa: v > 0 ? dodatnia : ujemna, wartosc: zJednostka(Math.abs(v), wielkosc) }];
    }

    const { min, max } = zakresRuchuWezla(r, stan, wezel, co);
    const [od, dokad] = znak === 1 ? [min, max] : [-max, -min];

    if (zapisZero(od, wielkosc) && zapisZero(dokad, wielkosc)) return [];

    return [{ nazwa: dodatnia, wartosc: `${liczba(od, wielkosc)} do ${zJednostka(dokad, wielkosc)}` }];
  });
}

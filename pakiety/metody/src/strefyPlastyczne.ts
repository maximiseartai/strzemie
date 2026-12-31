import { miejscaZerowe, przedzialyPreta, wartosc } from '@strzemie/uklady';
import type { Rozklad, ZadanieGraniczne } from './nosnosc.ts';

export interface StrefaPlastyczna {
  pret: number;
  od: number;
  do: number;
  rozciaga: 'dol' | 'gora';
  szczyt: { x: number; MkNm: number };
}

const NAJKROTSZA = 1e-9;

const wiekszy = (...miejsca: readonly StrefaPlastyczna['szczyt'][]): StrefaPlastyczna['szczyt'] => miejsca.reduce((a, b) => (b.MkNm > a.MkNm ? b : a));

function strefyPreta({ wynik, stan }: Rozklad['rachunek'], pret: number, granica: { dol: number; gora: number }): StrefaPlastyczna[] {
  return przedzialyPreta(wynik, stan, pret, 'M').flatMap(({ od, do: dokad, a }) => {
    const dlugosc = dokad - od;
    const przesuniety = (o: number) => a.map((v, k) => (k === 0 ? v - o : v));
    const szczyty = miejscaZerowe(Float64Array.from({ length: a.length - 1 }, (_, k) => (k + 1) * a[k + 1]!), dlugosc);
    const ciecia = [0, ...miejscaZerowe(przesuniety(granica.dol), dlugosc), ...miejscaZerowe(przesuniety(-granica.gora), dlugosc), dlugosc].toSorted((p, q) => p - q);

    return ciecia.slice(1).flatMap((koniec, i): StrefaPlastyczna[] => {
      const poczatek = ciecia[i]!;
      const M = wartosc(a, (poczatek + koniec) / 2);

      if (koniec - poczatek < NAJKROTSZA || (M <= granica.dol && M >= -granica.gora)) return [];

      return [{ pret, od: od + poczatek, do: od + koniec, rozciaga: M > 0 ? 'dol' : 'gora', szczyt: wiekszy(...[poczatek, koniec, ...szczyty.filter((t) => t > poczatek && t < koniec)].map((t) => ({ x: od + t, MkNm: Math.abs(wartosc(a, t)) }))) }];
    });
  });
}

function polaczone(strefy: readonly StrefaPlastyczna[]): StrefaPlastyczna[] {
  const gotowe: StrefaPlastyczna[] = [];

  for (const q of strefy) {
    const poprzednia = gotowe.at(-1);

    if (poprzednia?.pret === q.pret && poprzednia.rozciaga === q.rozciaga && q.od - poprzednia.do < NAJKROTSZA) {
      poprzednia.do = q.do;
      poprzednia.szczyt = wiekszy(poprzednia.szczyt, q.szczyt);
    } else gotowe.push({ ...q });
  }

  return gotowe;
}

export function strefyPlastyczne({ nosnosci }: Pick<ZadanieGraniczne, 'nosnosci'>, { rachunek }: Rozklad, sprezystaCzesc: number): StrefaPlastyczna[] {
  return polaczone(nosnosci.flatMap((n, pret) => {
    const { dol, gora } = n.w(0);

    return strefyPreta(rachunek, pret, { dol: dol * sprezystaCzesc, gora: gora * sprezystaCzesc });
  }));
}

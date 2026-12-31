/** Działanie, z którego wychodzi obciążenie belki. Ten sam zapis stoi na ekranie i w notce. */
import { zbierzStrop, type Projekt, type Strop } from '@strzemie/silnik';
import { zapis, zJednostka } from '../format.ts';

export interface WierszRachunku {
  nazwa: string;
  /** Na przykład „6,06 kN/m² · 5,00 m”. */
  dzialanie: string;
  wynik: string;
}

const m2 = (v: number): string => `${zapis(v, 2)}\u202fkN/m²`;

type NaOdcinku = { x1: number; x2: number } | { x1?: undefined };

export type ObciazenieZeStropu = NaOdcinku & {
  rodzaj: string;
  zeStropu?: { czesc: 'stale' | 'zmienne' } | undefined;
};

export function rachunek(strop: Strop, belka: Pick<Projekt['belka'], 'dlugosc' | 'podpory'>, obciazenia: readonly ObciazenieZeStropu[]): WierszRachunku[] {
  const uzytkowe = obciazenia.find((o) => o.zeStropu?.czesc === 'zmienne');
  const zakres = strop.rozklad.rodzaj === 'pasmo' && uzytkowe?.x1 !== undefined ? { x1: uzytkowe.x1, x2: uzytkowe.x2 } : undefined;
  const { g, q, alfaA, szerokosc, stale, zmienne } = zbierzStrop(strop, belka, zakres);
  const razy = `\u00a0· ${zJednostka(szerokosc, 'polozenie')}`;
  // Pod trapezem i trójkątem to wartość w najwyższym miejscu.
  const wynik = (v: number) => `${strop.rozklad.rodzaj === 'krzyzowo' ? 'do ' : ''}${zJednostka(v, 'liniowe')}`;
  return [
    { nazwa: 'Stałe', dzialanie: `${m2(g)}${razy}`, wynik: wynik(stale) },
    { nazwa: 'Użytkowe', dzialanie: `${alfaA < 1 ? `${zapis(alfaA, 2)}\u00a0· ` : ''}${m2(q / alfaA)}${razy}`, wynik: wynik(zmienne) },
  ];
}

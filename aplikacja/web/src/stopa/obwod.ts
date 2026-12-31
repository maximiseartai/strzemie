/** Obwód przebicia, na który ktoś patrzy: wskazany ręką albo najgorszy. */
import { najdalszyObwod, przebicieNaObwodzie, type ObwodPrzebicia, type Podparcie } from '@strzemie/silnik';
import type { Obraz } from './przestrzen.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Obwod {
  o: ObwodPrzebicia;
  podparcie: Podparcie;
  /** m. Do 2d albo do krawędzi stopnia. */
  najdalej: number;
  /** Średnia wysokość użyteczna, m. */
  d: number;
  /** Położenie najgorszego obwodu. null = każdy wychodzi poza stopę. */
  najgorszy: number | null;
}

/** null = ława, stopa, która się przewraca, albo taka, której nie da się policzyć. */
export function obwodNaRysunku({ policzone }: Obraz, wskazany: number | null): Obwod | null {
  const p = policzone?.wynik.przebicie;
  if (!policzone || !p) return null;
  const { dane, wynik } = policzone;
  const najdalej = najdalszyObwod(dane, p.podparcie, p.d);
  const a = Math.min(wskazany ?? p.krytyczny?.a ?? najdalej / 2, najdalej);
  // Kombinacja jest ta, która decyduje o przebiciu, a nie ta z rysunku nacisku, bo pytanie brzmi, czy słup przebije stopę.
  const o = przebicieNaObwodzie(dane, wynik.ciezar, wymagane(wynik.kombinacje[p.kombinacja], 'kombinacja'), a, p.podparcie);
  return o && { o, podparcie: p.podparcie, najdalej, d: p.d / 1000, najgorszy: p.krytyczny?.a ?? null };
}

/** Odległość punktu od lica słupa, m. W środku słupa ujemna. */
export function odSlupa({ bok, promien }: Pick<Podparcie, 'bok' | 'promien'>, srodek: { L: number; B: number }, p: { L: number; B: number }): number {
  const [x, y] = [Math.abs(p.L - srodek.L), Math.abs(p.B - srodek.B)];
  if (promien !== null) return Math.hypot(x, y) - promien;
  const [dx, dy] = [x - bok.L / 2, y - bok.B / 2];
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
}

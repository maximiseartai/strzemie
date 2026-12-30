/** Drobne odczyty z modelu, wspólne dla modułów ruchu. Położenia w m, wymiary przekroju w modelu w mm. */
import type { Model } from '../model.ts';
import type { Odcinek } from '../przekroj/geometria.ts';
import { ostatniaStacja, pierwszaStacja } from '../statyka/uklad.ts';
import type { Proba, Tablica } from '../wyniki.ts';

export const MM = 1e-3;
export const sekcjaW = (model: Model, x: number) => model.sekcje.find((s) => x >= s.odX && x <= s.doX) ?? model.sekcje.at(-1)!;
export const strzemionaW = (model: Model, x: number) => sekcjaW(model, x).strzemiona;

export const pretyW = (model: Model, x: number, strona: 'dol' | 'gora') => {
  const srodek = model.geometria.h / 2;
  return sekcjaW(model, x).prety.filter((p) => (strona === 'dol' ? p.y < srodek : p.y > srodek));
};

/** Podpora, do której pręty oderwały się od betonu. Za przegub nie sięgają, bo są w nim przecięte. */
export function odspojoneDo({ projekt: { belka: { przeguby = [] } } }: Model, { zniszczenie: z }: Proba): number | null {
  if (z.rodzaj !== 'rysaUkosna' || z.odspojenieDo === null) return null;
  const [a, b] = [Math.min(z.x1, z.odspojenieDo), Math.max(z.x1, z.odspojenieDo)];
  return przeguby.some((g) => g.x > a && g.x < b) ? null : z.odspojenieDo;
}

/** Wartość pola w miejscu `x`. W miejscu skoku ta z podanej strony. */
export function wartosc(stacje: Tablica, pole: Tablica, x: number, strona: 'lewa' | 'prawa'): number {
  const i = strona === 'lewa' ? pierwszaStacja(stacje, x) : ostatniaStacja(stacje, x);
  if (stacje[i] === x) return pole[i]!;
  const b = Math.min(Math.max(pierwszaStacja(stacje, x), 1), stacje.length - 1);
  const u = (x - stacje[b - 1]!) / (stacje[b]! - stacje[b - 1]!);
  return pole[b - 1]! + (pole[b]! - pole[b - 1]!) * u;
}

/** Szerokość betonu na wysokości `y`. W skrzynce suma ścianek. */
export const szerokosc = ({ geometria: g }: Model, y: number): number => g.szerokosc(Math.min(Math.max(y * 1000, 0), g.h)) * MM;

/** Beton na wysokości `y`, od lewej: jeden odcinek, a na wysokości otworu skrzynki dwa. */
export const odcinkiBetonu = ({ geometria: { kawalki, h } }: Model, y: number): Odcinek[] => {
  const mm = Math.min(Math.max(y * 1000, 1e-6), h - 1e-6);
  return kawalki.filter((k) => mm >= k.y0 && mm < k.y1).map(({ y0, y1, dol, gora }) => {
    const u = (mm - y0) / (y1 - y0);
    return { od: (dol.od + (gora.od - dol.od) * u) * MM, do: (dol.do + (gora.do - dol.do) * u) * MM };
  });
};

/** Odległość zewnętrznych boków środników. Od niej zależy, jak daleko sięga rysa, która owija belkę. */
export const szerokoscSrodnikow = ({ geometria: { srodniki } }: Model): number => {
  const [a, b] = [srodniki[0]!, srodniki.at(-1)!];
  return (b.z + b.b / 2 - (a.z - a.b / 2)) * MM;
};

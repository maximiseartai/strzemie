/** Gdzie na ekranie leży punkt ściany albo płyty. Ściana stoi w płaszczyźnie x, y, a płyta leży: jej y idzie w głąb, a ugięcie w dół. */
import type { Powierzchnia, Punkt } from '@strzemie/powierzchnie';
import { iloczyn, naPlaszczyznie, osieKamery, rzut, type Kamera, type Px } from '../uklad/kamera.ts';
import { obszar, type Obszar } from '@strzemie/edycja/powierzchnia';

type P3 = { x: number; y: number; z: number };
type Praca = Powierzchnia['praca'];

/** @param h odległość od środka grubości, m: ku patrzącemu na ścianę albo w górę nad płytą */
export const wSwiat = (praca: Praca, { x, y }: Punkt, h = 0): P3 => (praca === 'tarcza' ? { x, y, z: h } : { x, y: h, z: -y });

/** Rysunek leży na ścianie od strony patrzącego, a na płycie zawsze na wierzchu. */
export function naWierzchu({ praca, grubosc }: Pick<Powierzchnia, 'praca' | 'grubosc'>, k: Kamera): number {
  return (praca === 'tarcza' && osieKamery(k).oko.z < 0 ? -1 : 1) * (grubosc / 2000);
}

export type NaEkran = (q: Punkt, h?: number) => Px;
/** @param h nad środkiem grubości, m. Brak = na wierzchu */
export function naEkran(p: Pick<Powierzchnia, 'praca' | 'grubosc'>, k: Kamera): NaEkran {
  const [E, wierzch] = [rzut(k), naWierzchu(p, k)];
  return (q, h = wierzch) => E(wSwiat(p.praca, q, h));
}

/** Miejsce pod kursorem. null = płaszczyznę widać z krawędzi. */
export function zEkranu(p: Pick<Powierzchnia, 'praca' | 'grubosc'>, k: Kamera, gdzie: Px): Punkt | null {
  const q = p.praca === 'tarcza' ? naPlaszczyznie(k, gdzie, 'z', naWierzchu(p, k)) : naPlaszczyznie(k, gdzie, 'y', naWierzchu(p, k));
  return q && (p.praca === 'tarcza' ? { x: q.x, y: q.y } : { x: q.x, y: -q.z });
}

/** Jak wysoko sięga to, co ma swoje wymiary w metrach: ściany pod płytą i cokoły pod ścianą. */
export const PODPARCIE = 0.5;

/** Osiem rogów bryły, od których liczy się kadr. */
export function rogiBryly({ praca, grubosc, obrys }: Pick<Powierzchnia, 'praca' | 'grubosc' | 'obrys'>): P3[] {
  const o: Obszar = obrys.length > 0 ? obszar(obrys) : { x0: 0, x1: 6, y0: 0, y1: 3.5 };
  const h = grubosc / 2000;
  const [dol, gora] = praca === 'tarcza' ? [-h, h] : [-h - PODPARCIE, h];
  return [o.x0, o.x1].flatMap((x) => [o.y0, o.y1].flatMap((y) => [dol, gora].map((v) => wSwiat(praca, { x, y }, v))));
}

export interface Wolne { lewo: number; prawo: number; gora: number; dol: number }

/** Kamera, w której cała bryła mieści się w wolnym miejscu, a wokół niej zostaje miejsce na podpisy o stałym rozmiarze. */
export function kadruj(p: Pick<Powierzchnia, 'praca' | 'grubosc' | 'obrys'>, strona: Pick<Kamera, 'az' | 'el'>, wolne: Wolne, zapas: Wolne): Kamera {
  const { prawo, gora } = osieKamery(strona);
  const rogi = rogiBryly(p);
  const [u, v] = [rogi.map((q) => iloczyn(q, prawo)), rogi.map((q) => iloczyn(q, gora))];
  const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)];
  const [szer, wys] = [wolne.prawo - wolne.lewo - zapas.lewo - zapas.prawo, wolne.dol - wolne.gora - zapas.gora - zapas.dol];
  const s = Math.min(Math.max(Math.min(szer / Math.max(u1 - u0, 1e-6), wys / Math.max(v1 - v0, 1e-6)), 5), 260);
  // Środek bryły trafia w środek miejsca, które zostało po odjęciu podpisów.
  return {
    ...strona, s, srodek: { x: 0, y: 0, z: 0 },
    cx: wolne.lewo + zapas.lewo + szer / 2 - (s * (u0 + u1)) / 2, cy: wolne.gora + zapas.gora + wys / 2 + (s * (v0 + v1)) / 2,
  };
}
export const doKamery = ({ az, el }: Kamera): Pick<Kamera, 'az' | 'el'> => ({ az, el });

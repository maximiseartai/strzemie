/** Z czego składa się to, co stoi przy belce: egzemplarze prostych brył i pomoc przy ich ustawianiu. Wszystko w metrach, przed ugięciem. */
import { Matrix4, Vector3 } from 'three';
import type { Geometria } from '@strzemie/silnik';
import type { Zaznaczenie } from '../stan/widok.ts';
import { wymagane } from '@strzemie/silnik/krotki';

/** Jeden egzemplarz bryły. Przesuwa się razem z punktem belki (kx, ky), do którego jest przyczepiony. */
export interface Egzemplarz {
  macierz: Matrix4;
  kx: number;
  /** Zero: podpora, której ta część przechyla się razem z końcem belki. Mniej: część podpory, która stoi prosto. Więcej: obciążenie. */
  ky: number;
  /** Numer w `elementy`. */
  element: number;
  /** Cokół lub ściana, a nie rzecz do chwycenia. */
  neutralny: boolean;
  /** Przykręcone do belki w `kx`: jedzie i obraca się dokładnie tak jak ona, także gdy sięga za przegub. */
  sztywno?: true;
  /** Podpora ustępuje: poniżej pierwszej wysokości stoi, powyżej drugiej idzie za belką, a między nimi się ściska. */
  sciska?: readonly [stoi: number, idzie: number];
}

/** To, co można wskazać i przesunąć. Trafienie sprawdzamy na ekranie, bo strzałka ma kilka pikseli szerokości. */
export interface Element {
  zaznaczenie: Zaznaczenie;
  /** Łamana albo punkty bryły, m. */
  punkty: Vector3[];
  /** Kształt pełny, a nie sama linia. */
  pelny: boolean;
  /** Miejsce na belce, do którego element jest przyczepiony. null = każdy punkt osobno. */
  kx: number | null;
}

const GORA = new Vector3(0, 1, 0);

/** Walec, stożek albo sprężyna (oś y, wysokość 1) postawione od `a` w kierunku `k` na długość `dl`. */
export function wzdluz(a: Vector3, k: Vector3, dl: number, r: number): Matrix4 {
  const obrot = new Matrix4();
  const y = k.clone().normalize();
  const x = new Vector3().crossVectors(Math.abs(y.y) > 0.99 ? new Vector3(0, 0, 1) : GORA, y).normalize();
  const z = new Vector3().crossVectors(x, y);
  obrot.makeBasis(x.multiplyScalar(r), y.multiplyScalar(dl), z.multiplyScalar(r));
  return obrot.setPosition(a);
}

export const pudlo = (x: number, y: number, z: number, dx: number, dy: number, dz: number): Matrix4 =>
  new Matrix4().makeScale(dx, dy, dz).setPosition(x, y, z);

/** Pudło od i do, wygodniejsze tam, gdzie części się stykają. */
export const miedzy = (x0: number, x1: number, y0: number, y1: number, z: number, dz: number): Matrix4 =>
  pudlo((x0 + x1) / 2, (y0 + y1) / 2, z, Math.abs(x1 - x0), Math.abs(y1 - y0), dz);

/** Jak daleko od punktu (y, z) w kierunku (uy, uz) kończy się beton, m. Zero, gdy punkt leży poza belką i linia w nią nie wchodzi. */
export function doKrawedzi({ obrys }: Pick<Geometria, 'obrys'>, y: number, z: number, uy: number, uz: number): number {
  let naj = 0;
  obrys.forEach((a, i) => {
    const b = wymagane(obrys[(i + 1) % obrys.length], 'naroże obrysu');
    const [ay, az, dy, dz] = [a.y / 1000 - y, a.z / 1000 - z, (b.y - a.y) / 1000, (b.z - a.z) / 1000];
    const wyznacznik = uz * dy - uy * dz;
    if (Math.abs(wyznacznik) < 1e-12) return;
    const t = (az * dy - ay * dz) / wyznacznik;
    const s = (az * uy - ay * uz) / wyznacznik;
    if (s >= -1e-9 && s <= 1 + 1e-9 && t > naj) naj = t;
  });
  return naj;
}

/** Geometrie w metrach: x od lewego końca belki, y od spodu, z od osi. Ugięcie dokłada shader. */
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pasmo } from '@strzemie/silnik';
import type { PunktOsi } from './zbrojenie.ts';

const PODZIAL_BELKI = 128;
const PODZIAL_PRETA = 96;

type Trojka = readonly [number, number, number];

function siatka(nazwaDodatkowej: string, skladowe: number) {
  const pozycje: number[] = [];
  const normalne: number[] = [];
  const dodatkowe: number[] = [];
  const indeksy: number[] = [];
  return {
    wierzcholek(p: Trojka, n: Trojka, ...dodatek: number[]): number {
      pozycje.push(...p);
      normalne.push(...n);
      dodatkowe.push(...dodatek);
      return pozycje.length / 3 - 1;
    },
    czworokat(a: number, b: number, c: number, d: number): void {
      indeksy.push(a, b, c, a, c, d);
    },
    geometria(): BufferGeometry {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pozycje, 3));
      g.setAttribute('normal', new Float32BufferAttribute(normalne, 3));
      g.setAttribute(nazwaDodatkowej, new Float32BufferAttribute(dodatkowe, skladowe));
      g.setIndex(indeksy);
      return g;
    },
  };
}

/** Obrys przekroju przeciwnie do ruchu wskazówek (z w prawo, y w górę), od prawego dolnego naroża. */
export function obrys(pasma: readonly Pasmo[]): { y: number; z: number }[] {
  const prawa = pasma.flatMap(({ y0, y1, b }) => [{ y: y0 / 1000, z: b / 2000 }, { y: y1 / 1000, z: b / 2000 }]);
  return [...prawa, ...prawa.toReversed().map(({ y, z }) => ({ y, z: -z }))];
}

/** Powierzchnia betonu. `aObwod` to droga po obwodzie przekroju, po której biegnie spirala rys. Na czołach jest ujemna. */
export function geometriaBetonu(pasma: readonly Pasmo[], L: number): BufferGeometry {
  const s = siatka('aObwod', 1);
  const punkty = obrys(pasma);
  let droga = 0;
  punkty.forEach((a, i) => {
    const b = punkty[(i + 1) % punkty.length]!;
    const dl = Math.hypot(b.y - a.y, b.z - a.z);
    if (dl === 0) return;
    const n: Trojka = [0, -(b.z - a.z) / dl, (b.y - a.y) / dl];
    for (let k = 0; k <= PODZIAL_BELKI; k++) {
      const x = (L * k) / PODZIAL_BELKI;
      const w = s.wierzcholek([x, a.y, a.z], n, droga);
      s.wierzcholek([x, b.y, b.z], n, droga + dl);
      if (k > 0) s.czworokat(w - 2, w, w + 1, w - 1);
    }
    droga += dl;
  });
  for (const [x, nx] of [[0, -1], [L, 1]] as const) dodajPrzekroj(s, pasma, x, nx);
  return s.geometria();
}

function dodajPrzekroj(s: ReturnType<typeof siatka>, pasma: readonly Pasmo[], x: number, nx: number): void {
  for (const { y0, y1, b } of pasma) {
    const z = (b / 2000) * nx;
    const n: Trojka = [nx, 0, 0];
    s.czworokat(
      s.wierzcholek([x, y0 / 1000, z], n, -1),
      s.wierzcholek([x, y0 / 1000, -z], n, -1),
      s.wierzcholek([x, y1 / 1000, -z], n, -1),
      s.wierzcholek([x, y1 / 1000, z], n, -1),
    );
  }
}

/** Wypełnienie przekroju w x = 0. Shader stawia je w miejscu cięcia. */
export function geometriaPrzekroju(pasma: readonly Pasmo[]): BufferGeometry {
  const s = siatka('aObwod', 1);
  dodajPrzekroj(s, pasma, 0, 1);
  return s.geometria();
}

function linie(punkty: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(punkty, 3));
  return g;
}

function obwodka(pasma: readonly Pasmo[], x: number): number[] {
  const punkty = obrys(pasma);
  return punkty.flatMap((a, i) => {
    const b = punkty[(i + 1) % punkty.length]!;
    return [x, a.y, a.z, x, b.y, b.z];
  });
}

export function geometriaKrawedzi(pasma: readonly Pasmo[], L: number): BufferGeometry {
  const podluzne = obrys(pasma).flatMap(({ y, z }) =>
    Array.from({ length: PODZIAL_BELKI }, (_, k) => [
      (L * k) / PODZIAL_BELKI, y, z, (L * (k + 1)) / PODZIAL_BELKI, y, z,
    ]).flat());
  return linie([...podluzne, ...obwodka(pasma, 0), ...obwodka(pasma, L)]);
}

export const geometriaObwodki = (pasma: readonly Pasmo[]): BufferGeometry => linie(obwodka(pasma, 0));

/** Ramka wokół przekroju, która pokazuje miejsce cięcia. */
export function geometriaRamki(pasma: readonly Pasmo[]): BufferGeometry {
  const h = pasma.at(-1)!.y1 / 1000;
  const b = Math.max(...pasma.map((p) => p.b)) / 1000;
  const luz = 0.07 * h;
  const g = 0.018 * h;
  const pion = (z: number) => new BoxGeometry(g, h + 2 * luz + g, g).translate(0, h / 2, z);
  const poziom = (y: number) => new BoxGeometry(g, g, b + 2 * luz + g).translate(0, y, 0);
  const czesci = [pion(-b / 2 - luz), pion(b / 2 + luz), poziom(-luz), poziom(h + luz)];
  const wynik = mergeGeometries(czesci);
  for (const c of czesci) c.dispose();
  return wynik;
}

const OBWOD_PRETA = 14;

/**
 * Rura wzdłuż osi. `aOs` niesie styczną do osi i drogę wzdłuż pręta w metrach, z których shader robi żebra.
 * Ostatni pierścień o promieniu zero zamyka koniec.
 */
function dodajRure(s: ReturnType<typeof siatka>, os: readonly Vector3[], promien: number, obwod: number): void {
  const styczna = (i: number) => new Vector3().subVectors(os[Math.min(i + 1, os.length - 1)]!, os[Math.max(i - 1, 0)]!).normalize();
  const n = new Vector3();
  const bok = new Vector3();
  const pierscien = (p: Vector3, t: Vector3, r: number, droga: number, czolo: number) => {
    // Oś pręta zawsze leży w płaszczyźnie prostopadłej do belki lub wzdłuż niej, więc wystarczy jeden wektor odniesienia.
    const odniesienie = Math.abs(t.x) > 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    bok.crossVectors(t, odniesienie).normalize();
    const drugi = new Vector3().crossVectors(t, bok);
    let pierwszy = -1;
    for (let k = 0; k <= obwod; k++) {
      const kat = (2 * Math.PI * k) / obwod;
      n.copy(bok).multiplyScalar(Math.cos(kat)).addScaledVector(drugi, Math.sin(kat));
      const w = s.wierzcholek(
        [p.x + n.x * r, p.y + n.y * r, p.z + n.z * r],
        czolo === 0 ? [n.x, n.y, n.z] : [t.x * czolo, t.y * czolo, t.z * czolo],
        t.x, t.y, t.z, droga,
      );
      if (k === 0) pierwszy = w;
    }
    return pierwszy;
  };
  const polacz = (a: number, b: number) => {
    for (let k = 0; k < obwod; k++) s.czworokat(a + k, a + k + 1, b + k + 1, b + k);
  };
  let droga = 0;
  let poprzedni = -1;
  os.forEach((p, i) => {
    const t = styczna(i);
    if (i > 0) droga += p.distanceTo(os[i - 1]!);
    if (i === 0) polacz(pierscien(p, t, 0, 0, -1), pierscien(p, t, promien, 0, -1));
    const biezacy = pierscien(p, t, promien, droga, 0);
    if (i > 0) polacz(poprzedni, biezacy);
    poprzedni = biezacy;
    if (i === os.length - 1) polacz(pierscien(p, t, promien, droga, 1), pierscien(p, t, 0, droga, 1));
  });
}

/** Pręt o długości i promieniu 1. Wymiary nadaje macierz egzemplarza. */
export function geometriaPreta(): BufferGeometry {
  const s = siatka('aOs', 4);
  dodajRure(s, Array.from({ length: PODZIAL_PRETA + 1 }, (_, i) => new Vector3(i / PODZIAL_PRETA, 0, 0)), 1, OBWOD_PRETA);
  return s.geometria();
}

/** Koło o promieniu 1 w płaszczyźnie przekroju: pręt na powierzchni cięcia. */
export function geometriaKola(): BufferGeometry {
  const g = new BufferGeometry();
  const N = 28;
  const punkty = [0, 0, 0, ...Array.from({ length: N }, (_, i) => {
    const kat = (2 * Math.PI * i) / N;
    return [0, Math.sin(kat), Math.cos(kat)];
  }).flat()];
  g.setAttribute('position', new Float32BufferAttribute(punkty, 3));
  g.setIndex(Array.from({ length: N }, (_, i) => [0, 1 + ((i + 1) % N), 1 + i]).flat());
  return g;
}

export function geometriaStrzemienia(osie: readonly PunktOsi[][], srednica: number): BufferGeometry {
  const s = siatka('aOs', 4);
  for (const os of osie) dodajRure(s, os.map(({ dx, y, z }) => new Vector3(dx, y, z)), srednica / 2000, 8);
  return s.geometria();
}

/** Walec i stożek od y = 0 do y = 1 o promieniu 1. */
export const geometriaWalca = (): BufferGeometry => new CylinderGeometry(1, 1, 1, 24).translate(0, 0.5, 0);
export const geometriaStozka = (): BufferGeometry => new CylinderGeometry(0, 1, 1, 24).translate(0, 0.5, 0);
export const geometriaPudla = (): BufferGeometry => new BoxGeometry(1, 1, 1);

/** Kąty początku i końca łuku momentu, rad. Grot stoi na końcu. */
export const LUK_OD = (-120 * Math.PI) / 180;
export const LUK_DO = (110 * Math.PI) / 180;
export const geometriaLuku = (): BufferGeometry =>
  new TorusGeometry(1, 0.03, 10, 48, LUK_DO - LUK_OD).rotateZ(LUK_OD);

export interface PasObciazenia {
  element: number;
  x1: number;
  x2: number;
  y: number;
  z: number;
  /** Wysokość bryły obciążenia na początku i na końcu, m. */
  h1: number;
  h2: number;
}

/** Półprzezroczyste ściany nad belką w miejscu obciążeń rozłożonych. `aPas`: numer elementu, 0 na dole i 1 na górze. */
export function geometriaPasow(pasy: readonly PasObciazenia[]): BufferGeometry {
  const s = siatka('aPas', 2);
  const N = 48;
  for (const p of pasy) {
    for (let k = 0; k <= N; k++) {
      const u = k / N;
      const x = p.x1 + (p.x2 - p.x1) * u;
      const w = s.wierzcholek([x, p.y, p.z], [0, 0, 1], p.element, 0);
      s.wierzcholek([x, p.y + Math.abs(p.h1 + (p.h2 - p.h1) * u), p.z], [0, 0, 1], p.element, 1);
      if (k > 0) s.czworokat(w - 2, w, w + 1, w - 1);
    }
  }
  return s.geometria();
}

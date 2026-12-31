/** Geometrie w metrach: x od lewego końca belki, y od spodu, z od osi. Ugięcie dokłada shader. */
import {
  BoxGeometry, BufferGeometry, Curve, CylinderGeometry, Float32BufferAttribute, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Geometria, Punkt } from '@strzemie/silnik';
import type { PunktOsi } from './zbrojenie.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const PODZIAL_BELKI = 128;
const PODZIAL_PRETA = 96;

/** Tyle oczek, żeby każda część belki uginała się równie gładko. */
const podzial = (od: number, doo: number, L: number): number => Math.max(Math.ceil((PODZIAL_BELKI * (doo - od)) / L), 1);

type Trojka = readonly [number, number, number];

function siatka(nazwaDodatkowej = '', skladowe = 1) {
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
      if (nazwaDodatkowej) g.setAttribute(nazwaDodatkowej, new Float32BufferAttribute(dodatkowe, skladowe));
      g.setIndex(indeksy);
      return g;
    },
  };
}

/** Krawędzie betonu w metrach: obrys przeciwnie do ruchu wskazówek i otwór skrzynki w przeciwną stronę, żeby normalne patrzyły w pustkę. */
function petle({ obrys, otwor }: Geometria): Punkt[][] {
  const wMetrach = (punkty: readonly Punkt[]) => punkty.map(({ y, z }) => ({ y: y / 1000, z: z / 1000 }));
  return otwor ? [wMetrach(obrys), wMetrach(otwor.toReversed())] : [wMetrach(obrys)];
}

const odcinki = (petla: readonly Punkt[]): [Punkt, Punkt][] => petla.map((a, i) => [a, wymagane(petla[(i + 1) % petla.length], 'pętla')]);

/** Powierzchnia betonu. `czesci` to odcinki między przegubami, każdy zamknięty z obu stron. */
export function geometriaBetonu(g: Geometria, L: number, czesci: readonly (readonly [od: number, doo: number])[] = [[0, L]]): BufferGeometry {
  const s = siatka();
  petle(g).flatMap(odcinki).forEach(([a, b]) => {
    const dl = Math.hypot(b.y - a.y, b.z - a.z);
    if (dl === 0) return;
    const n: Trojka = [0, -(b.z - a.z) / dl, (b.y - a.y) / dl];
    for (const [od, doo] of czesci) {
      const ile = podzial(od, doo, L);
      for (let k = 0; k <= ile; k++) {
        const x = od + ((doo - od) * k) / ile;
        const w = s.wierzcholek([x, a.y, a.z], n);
        s.wierzcholek([x, b.y, b.z], n);
        if (k > 0) s.czworokat(w - 2, w, w + 1, w - 1);
      }
    }
  });
  for (const [od, doo] of czesci) for (const [x, nx] of [[od, -1], [doo, 1]] as const) dodajPrzekroj(s, g, x, nx);
  return s.geometria();
}

function dodajPrzekroj(s: ReturnType<typeof siatka>, { kawalki }: Geometria, x: number, nx: number): void {
  const n: Trojka = [nx, 0, 0];
  for (const { y0, y1, dol, gora } of kawalki) {
    const rog = (y: number, z: number) => s.wierzcholek([x, y / 1000, z / 1000], n);
    const [a, b, c, d] = [rog(y0, dol.do), rog(y0, dol.od), rog(y1, gora.od), rog(y1, gora.do)];

    // Czoło po drugiej stronie belki patrzy w przeciwną stronę, więc obiegamy je odwrotnie.
    if (nx > 0) s.czworokat(a, b, c, d);
    else s.czworokat(b, a, d, c);
  }
}

/** Wypełnienie przekroju w x = 0. Shader stawia je w miejscu cięcia. */
export function geometriaPrzekroju(g: Geometria): BufferGeometry {
  const s = siatka();
  dodajPrzekroj(s, g, 0, 1);
  return s.geometria();
}

function linie(punkty: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(punkty, 3));
  return g;
}

const obwodka = (g: Geometria, x: number): number[] => petle(g).flatMap(odcinki).flatMap(([a, b]) => [x, a.y, a.z, x, b.y, b.z]);

export function geometriaKrawedzi(g: Geometria, L: number, czesci: readonly (readonly [od: number, doo: number])[] = [[0, L]]): BufferGeometry {
  return linie(czesci.flatMap(([od, doo]) => {
    const ile = podzial(od, doo, L);
    const x = (k: number) => od + ((doo - od) * k) / ile;
    const podluzne = petle(g).flat().flatMap(({ y, z }) => Array.from({ length: ile }, (_, k) => [x(k), y, z, x(k + 1), y, z]).flat());
    return [...podluzne, ...obwodka(g, od), ...obwodka(g, doo)];
  }));
}

export const geometriaObwodki = (g: Geometria): BufferGeometry => linie(obwodka(g, 0));

/** Ramka wokół przekroju, która pokazuje miejsce cięcia. */
export function geometriaRamki({ h: wysokosc, szerokoscCalkowita: { od, do: dokad } }: Geometria): BufferGeometry {
  const h = wysokosc / 1000;
  const b = (dokad - od) / 1000;
  const srodek = (od + dokad) / 2000;
  const luz = 0.07 * h;
  const g = 0.018 * h;
  const pion = (z: number) => new BoxGeometry(g, h + 2 * luz + g, g).translate(0, h / 2, srodek + z);
  const poziom = (y: number) => new BoxGeometry(g, g, b + 2 * luz + g).translate(0, y, srodek);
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
  const styczna = (i: number) => new Vector3().subVectors(wymagane(os[Math.min(i + 1, os.length - 1)], 'punkt osi'), wymagane(os[Math.max(i - 1, 0)], 'punkt osi')).normalize();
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
    if (i > 0) droga += p.distanceTo(wymagane(os[i - 1], 'punkt osi'));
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

/** Klin wpisany w sześcian o boku 1: podstawa na dole, wierzchołek wzdłuż osi z u góry. */
export function geometriaKlina(): BufferGeometry {
  const s = siatka();
  const [a, b, c] = [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]] as const;
  const sciana = (p: readonly [number, number], q: readonly [number, number]) => {
    const [nx, ny] = [q[1] - p[1], p[0] - q[0]];
    const dl = Math.hypot(nx, ny);
    const n: Trojka = [nx / dl, ny / dl, 0];
    const w = s.wierzcholek([p[0], p[1], 0.5], n);
    s.wierzcholek([p[0], p[1], -0.5], n);
    s.wierzcholek([q[0], q[1], -0.5], n);
    s.wierzcholek([q[0], q[1], 0.5], n);
    s.czworokat(w, w + 1, w + 2, w + 3);
  };
  sciana(a, b);
  sciana(b, c);
  sciana(c, a);
  for (const z of [0.5, -0.5]) {
    const rog = ([x, y]: readonly [number, number]) => s.wierzcholek([x, y, z], [0, 0, Math.sign(z)]);
    const [p, q, r] = z > 0 ? [rog(a), rog(b), rog(c)] : [rog(b), rog(a), rog(c)];

    s.czworokat(p, q, r, r);
  }
  return s.geometria();
}

const rura = (punkt: (u: number) => Vector3, odcinkow: number, r: number): BufferGeometry => {
  class Os extends Curve<Vector3> {
    override getPoint(u: number): Vector3 { return punkt(u); }
  }
  return new TubeGeometry(new Os(), odcinkow, r, 8);
};

/** Sprężyna o promieniu 1 od y = 0 do y = 1. Drut jest spłaszczony tak, że po rozciągnięciu do proporcji `promien` znowu jest okrągły. */
export function geometriaSprezyny(promien: number): BufferGeometry {
  const zwojow = 4.5;
  const g = rura((u) => new Vector3(Math.cos(2 * Math.PI * zwojow * u), 0.04 + 0.92 * u, Math.sin(2 * Math.PI * zwojow * u)).multiply(new Vector3(0.86, 1 / promien, 0.86)), 180, 0.14);
  g.scale(1, promien, 1);
  g.computeVertexNormals();
  return g;
}

/** Płaska spirala o promieniu 1 wokół osi y. */
export const geometriaSpirali = (): BufferGeometry =>
  rura((u) => { const kat = 2 * Math.PI * 2.75 * u; const r = 0.16 + 0.78 * u; return new Vector3(r * Math.cos(kat), 0, r * Math.sin(kat)); }, 160, 0.06);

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
  /** W którą stronę pasmo rośnie. Zwykle prosto w górę. */
  ku: Vector3;
}

/** Półprzezroczyste ściany nad belką w miejscu obciążeń rozłożonych. `aPas`: numer elementu, 0 na dole i 1 na górze. */
export function geometriaPasow(pasy: readonly PasObciazenia[]): BufferGeometry {
  const s = siatka('aPas', 2);
  for (const p of pasy) {
    // Pęknięta belka przerywa pasmo w jednym oczku tej siatki, więc oczko musi być wąskie jak rysa.
    const N = Math.min(Math.max(Math.ceil((p.x2 - p.x1) / 0.02), 48), 400);
    for (let k = 0; k <= N; k++) {
      const u = k / N;
      const x = p.x1 + (p.x2 - p.x1) * u;
      const w = s.wierzcholek([x, p.y, p.z], [0, 0, 1], p.element, 0);
      const h = Math.abs(p.h1 + (p.h2 - p.h1) * u);
      s.wierzcholek([x + h * p.ku.x, p.y + h * p.ku.y, p.z + h * p.ku.z], [0, 0, 1], p.element, 1);
      if (k > 0) s.czworokat(w - 2, w, w + 1, w - 1);
    }
  }
  return s.geometria();
}

const PODZIAL_WYKRESU = 256;
/** Tyle kresek ma wykres na tablicy: dość, żeby czytać wysokość, i za mało, żeby zlały się w plamę. */
const KRESKI_WYKRESU = 48;
/** Grubość na ekranie, px. Po niej shader odróżnia kreskę od linii. */
const GRUBOSC = { kreska: 1, podstawa: 1.5, linia: 2.5 } as const;

/** Wykres na bryle w obu płaszczyznach. Niesie same miejsca wzdłuż belki, a wysokość bierze shader z tablicy pól. */
export function geometriaWykresu(L: number, wBok: boolean): { wypelnienie: BufferGeometry; linie: BufferGeometry } {
  const [pola, linie] = [siatka('aWykres', 4), siatka('aWykres', 4)];
  for (const plaszczyzna of wBok ? [0, 1] : [0]) {
    const punkt = (s: typeof pola, x: number, t: number, bok: number, grubosc: number) => s.wierzcholek([x, 0, 0], [0, 0, 1], plaszczyzna, t, bok, grubosc);
    for (let k = 0; k <= PODZIAL_WYKRESU; k++) {
      const x = (L * k) / PODZIAL_WYKRESU;
      const w = punkt(pola, x, 0, 0, 0);
      punkt(pola, x, 1, 0, 0);
      if (k > 0) pola.czworokat(w - 2, w, w + 1, w - 1);
    }
    for (let k = 1; k < KRESKI_WYKRESU; k++) {
      const x = (L * k) / KRESKI_WYKRESU;
      const w = punkt(linie, x, 0, -1, GRUBOSC.kreska);
      punkt(linie, x, 0, 1, GRUBOSC.kreska);
      punkt(linie, x, 1, -1, GRUBOSC.kreska);
      punkt(linie, x, 1, 1, GRUBOSC.kreska);
      linie.czworokat(w, w + 1, w + 3, w + 2);
    }
    for (const [t, grubosc] of [[0, GRUBOSC.podstawa], [1, GRUBOSC.linia]] as const) {
      for (let k = 0; k <= PODZIAL_WYKRESU; k++) {
        // Kierunek wstęgi liczy się w stronę środka belki, więc za nim boki zamieniają się miejscami.
        const x = (L * k) / PODZIAL_WYKRESU;
        const bok = x > 0.5 * L ? -1 : 1;
        const w = punkt(linie, x, t, -bok, grubosc);
        punkt(linie, x, t, bok, grubosc);
        if (k > 0) linie.czworokat(w - 2, w, w + 1, w - 1);
      }
    }
  }
  return { wypelnienie: pola.geometria(), linie: linie.geometria() };
}

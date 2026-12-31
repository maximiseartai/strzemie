/** Beton ściany albo ugięta płyta jako bryła, a pod nią szare podpory. Kamera i kreski należą do rysunku. */
import { zapamietajRysunek } from '../scena/plotna.ts';
import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, HemisphereLight, Matrix4, Mesh, MeshLambertMaterial, OrthographicCamera, Scene, ShapeUtils, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { naKrawedzi, zakresNaKrawedzi, type Powierzchnia, type Punkt, type Siatka } from '@strzemie/powierzchnie';
import { naHex } from '../ui/kolor.ts';
import { osieKamery, type Kamera } from '../kamera/rzut.ts';
import { krawedz, naZewnatrz } from '@strzemie/edycja/powierzchnia';
import { PODPARCIE, wSwiat } from './przestrzen.ts';
import { paryWKolo, wTrojke, wymagane } from '@strzemie/silnik/krotki';
import { petleZ } from './czesci.ts';
import { zszyj } from '../zszyj.ts';

export interface Rysunek3D {
  beton(b: Bufor | null): void;
  podpory(b: Bufor | null): void;
  /** Cały beton przesunięty i obrócony, gdy nic go nie trzyma. */
  wychyl(r: { x: number; y: number; obrot: number; wokol: Punkt } | null, ile: number): void;
  rysuj(k: Kamera): void;
  rozmiar(szer: number, wys: number): void;
  zwolnij(): void;
}

/** null = przeglądarka nie daje karty graficznej. Zostaje wtedy rysunek kreskami. */
export function utworzRysunek(plotno: HTMLCanvasElement): Rysunek3D | null {
  let karta: WebGLRenderer;
  try {
    karta = new WebGLRenderer({ canvas: plotno, antialias: true, alpha: true });
  } catch {
    return null;
  }
  karta.setPixelRatio(Math.min(devicePixelRatio, 2));
  karta.setClearColor(0, 0);
  const scena = new Scene();
  const oko = new OrthographicCamera(-1, 1, 1, -1, 0.1, 4000);
  oko.matrixAutoUpdate = false;
  oko.matrixWorldAutoUpdate = false;
  scena.add(new HemisphereLight(0xffffff, 0xb9c4c6, 2.1));
  const slonce = new DirectionalLight(0xffffff, 1.7);
  slonce.position.set(-4, 9, 7);
  scena.add(slonce);
  const siatka = () => {
    const m = new Mesh(new BufferGeometry(), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }));
    m.frustumCulled = false;
    scena.add(m);
    return m;
  };
  const [beton, podpory] = [siatka(), siatka()];
  const wymien = (m: ReturnType<typeof siatka>) => (b: Bufor | null) => {
    m.geometry.dispose();
    m.geometry = new BufferGeometry();
    m.visible = b !== null;
    if (!b) return;
    m.geometry.setAttribute('position', new BufferAttribute(b.miejsca instanceof Float32Array ? b.miejsca : Float32Array.from(b.miejsca), 3));
    m.geometry.setAttribute('color', new BufferAttribute(b.kolory instanceof Float32Array ? b.kolory : Float32Array.from(b.kolory), 3));
    if (b.indeksy) m.geometry.setIndex(new BufferAttribute(b.indeksy, 1));
    m.geometry.computeVertexNormals();
  };
  let [szer, wys] = [1, 1];
  return {
    beton: wymien(beton), podpory: wymien(podpory),
    wychyl(r, ile) {
      beton.matrixAutoUpdate = false;
      beton.matrix.identity();
      if (r && Math.abs(r.obrot) > 1e-6) {
        beton.matrix.makeTranslation(r.wokol.x, r.wokol.y, 0).multiply(new Matrix4().makeRotationZ(r.obrot * ile)).multiply(new Matrix4().makeTranslation(-r.wokol.x, -r.wokol.y, 0));
      } else if (r) beton.matrix.makeTranslation(r.x * ile, r.y * ile, 0);
    },
    rysuj(k) {
      const { prawo, gora, oko: o } = osieKamery(k);
      Object.assign(oko, { left: -k.cx / k.s, right: (szer - k.cx) / k.s, top: k.cy / k.s, bottom: -(wys - k.cy) / k.s });
      oko.updateProjectionMatrix();
      const daleko = 1000;
      const M = new Matrix4().makeBasis(new Vector3(prawo.x, prawo.y, prawo.z), new Vector3(gora.x, gora.y, gora.z), new Vector3(o.x, o.y, o.z));
      M.setPosition(k.srodek.x + o.x * daleko, k.srodek.y + o.y * daleko, k.srodek.z + o.z * daleko);
      oko.matrix.copy(M);
      oko.matrixWorld.copy(M);
      oko.matrixWorldInverse.copy(M).invert();
      karta.render(scena, oko);
      zapamietajRysunek(plotno, () => karta.render(scena, oko));
    },
    rozmiar(w, h) {
      if (w === szer && h === wys) return;
      [szer, wys] = [w, h];
      karta.setSize(w, h, false);
    },
    zwolnij() {
      for (const m of [beton, podpory]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      karta.dispose();
    },
  };
}

// ---------------------------------------------------------------- kolory

export type Barwa = readonly [number, number, number];
const barwy = new Map<string, Color>();
const kolor = (css: string): Color => { let c = barwy.get(css); if (!c) barwy.set(css, (c = new Color().setStyle(naHex(css), SRGBColorSpace))); return c; };
const robocza = new Color();
export function mieszaj(a: string, b: string, t: number): Barwa {
  robocza.copy(kolor(a)).lerp(kolor(b), t);
  return [robocza.r, robocza.g, robocza.b];
}
/** Beton bez żadnej wielkości: tak jasny, żeby wszystko, co na nim leży, było od niego wyraźniejsze. */
export const BETON = (): Barwa => mieszaj('var(--dane-1)', 'var(--tlo)', 0.55);
/** Jedna rampa programu, od zera do największej wartości. */
export const rampa = (v: number): Barwa => { const t = Math.min(Math.max(v, 0), 1); return t < 0.5 ? mieszaj('var(--dane-1)', 'var(--dane-2)', 2 * t) : mieszaj('var(--dane-2)', 'var(--dane-3)', 2 * t - 1); };

// ---------------------------------------------------------------- bryły

export interface Bufor {
  miejsca: number[] | Float32Array;
  kolory: number[] | Float32Array;
  indeksy?: Uint32Array;
}
type Trojka = readonly [number, number, number];


function pisz(miejsca: number[], kolory: number[]) {
  const w = (praca: Powierzchnia['praca'], q: Punkt, h: number): Trojka => { const v = wSwiat(praca, q, h); return [v.x, v.y, v.z]; };
  const trojkat = (a: Trojka, b: Trojka, c: Trojka, k: Barwa) => { miejsca.push(...a, ...b, ...c); kolory.push(...k, ...k, ...k); };
  return { w, trojkat, sciana: (a: Trojka, b: Trojka, c: Trojka, d: Trojka, k: Barwa) => { trojkat(a, b, c, k); trojkat(a, c, d, k); } };
}

export function trojkatyZDziurami(petle: readonly (readonly Punkt[])[]): [number, number, number][] {
  const [obrys, ...dziury] = petle.map((n) => n.map((q) => new Vector2(q.x, q.y)));

  return ShapeUtils.triangulateShape(wymagane(obrys, 'obrys kształtu'), dziury).map((t) => wTrojke([0, 1, 2], (i) => wymagane(t[i], 'wierzchołek trójkąta')));
}

/** Kształt wprost z dokumentu, więc idzie za ręką bez czekania na obliczenia. */
export function brylaKsztaltu(p: Powierzchnia): Bufor {
  const [miejsca, kolory]: [number[], number[]] = [[], []];
  const { w, trojkat, sciana } = pisz(miejsca, kolory);
  const petle = petleZ(p);
  const h = p.grubosc / 2000;
  const k = BETON();
  const wszystkie = petle.flat();
  for (const [a, b, c] of trojkatyZDziurami(petle)) for (const z of [h, -h]) trojkat(w(p.praca, wymagane(wszystkie[a], 'pozycja'), z), w(p.praca, wymagane(wszystkie[b], 'pozycja'), z), w(p.praca, wymagane(wszystkie[c], 'pozycja'), z), k);
  for (const n of petle) n.forEach((a, i) => { const b = wymagane(n[(i + 1) % n.length], 'wartość'); sciana(w(p.praca, a, h), w(p.praca, b, h), w(p.praca, b, -h), w(p.praca, a, -h), k); });
  return { miejsca, kolory };
}

/** Bryła na trójkątach obliczeń: pokolorowana wielkością, a płyta także ugięta. Boki mają kolor brzegu. */
export function brylaSiatki({ x, y, wierzcholki: n, trojkaty, brzeg }: Siatka, { praca, grubosc }: Pick<Powierzchnia, 'praca' | 'grubosc'>, kolorW: (i: number) => Barwa, ugiecie: ((i: number) => number) | null): Bufor {
  const boki = brzeg.flat();
  const [miejsca, kolory] = [new Float32Array(3 * (2 * n + 4 * boki.length)), new Float32Array(3 * (2 * n + 4 * boki.length))];
  const indeksy = new Uint32Array(2 * trojkaty.length + 6 * boki.length);
  const h = grubosc / 2000;
  const wpisz = (j: number, i: number, z: number) => {
    const v = wSwiat(praca, { x: wymagane(x[i], 'położenie'), y: wymagane(y[i], 'rzędna') }, z + (ugiecie ? ugiecie(i) : 0));
    miejsca.set([v.x, v.y, v.z], 3 * j);
    kolory.set(kolorW(i), 3 * j);
  };
  for (let i = 0; i < n; i++) { wpisz(i, i, h); wpisz(n + i, i, -h); }
  for (let t = 0; t < trojkaty.length; t += 3) {
    const [a, b, c] = [wymagane(trojkaty[t], 'trójkąt'), wymagane(trojkaty[t + 1], 'trójkąt'), wymagane(trojkaty[t + 2], 'trójkąt')];
    indeksy.set([a, b, c, n + a, n + c, n + b], 2 * t);
  }
  // Bok ma własne wierzchołki, więc krawędź płyty zostaje ostra.
  boki.forEach((b, i) => {
    const j = 2 * n + 4 * i;
    wpisz(j, b.a, h); wpisz(j + 1, b.b, h); wpisz(j + 2, b.b, -h); wpisz(j + 3, b.a, -h);
    indeksy.set([j, j + 1, j + 2, j, j + 2, j + 3], 2 * trojkaty.length + 6 * i);
  });
  return { miejsca, kolory, indeksy };
}

const GRUBOSC_SCIANY = 0.24;
/** Szare podpory: słupki pod ścianą, a pod płytą ściany i słupy. Na wprost ich miejsce zajmuje znak podpory. */
export function brylaPodpor(p: Powierzchnia): Bufor {
  const [miejsca, kolory]: [number[], number[]] = [[], []];
  const { w, sciana } = pisz(miejsca, kolory);
  const szary = mieszaj('var(--tekst)', 'var(--tlo)', 0.78);
  /** Graniastosłup na czworokącie w płaszczyźnie powierzchni, od `h0` do `h1` w poprzek niej. */
  const klocek = (n: readonly [Punkt, Punkt, Punkt, Punkt], h0: number, h1: number) => {
    const naWysokosci = (h: number): [Trojka, Trojka, Trojka, Trojka] => [w(p.praca, n[0], h), w(p.praca, n[1], h), w(p.praca, n[2], h), w(p.praca, n[3], h)];
    const [d, g] = [naWysokosci(h0), naWysokosci(h1)];

    sciana(...d, szary);
    sciana(...g, szary);

    for (const [dol, gora] of zszyj(paryWKolo(d), paryWKolo(g), 'bok słupa')) sciana(dol[0], dol[1], gora[1], gora[0], szary);
  };
  const h = p.grubosc / 2000;
  for (const v of p.podpory) {
    if (p.praca === 'plyta' && v.rodzaj === 'slup' && 'a' in v && typeof v.a === 'number') {
      const [a, b] = [v.a / 2000, v.b / 2000];
      klocek([{ x: v.x - a, y: v.y - b }, { x: v.x + a, y: v.y - b }, { x: v.x + a, y: v.y + b }, { x: v.x - a, y: v.y + b }], -h - PODPARCIE, -h - 0.01);
      continue;
    }
    if (!('krawedz' in v)) continue;
    const k = krawedz(p, v.krawedz);
    if (!k || k.kolo) continue;
    const [od, dokad] = zakresNaKrawedzi(v, k.dlugosc);
    const [A, B] = [naKrawedzi(k, od), naKrawedzi(k, dokad)];
    const n = naZewnatrz(p, k);
    const odsun = (q: Punkt, o: number): Punkt => ({ x: q.x + n.x * o, y: q.y + n.y * o });
    if (p.praca === 'tarcza') klocek([odsun(A, 0.01), odsun(B, 0.01), odsun(B, PODPARCIE), odsun(A, PODPARCIE)], -h, h);
    else klocek([odsun(A, -GRUBOSC_SCIANY), odsun(B, -GRUBOSC_SCIANY), B, A], -h - PODPARCIE, -h - 0.01);
  }
  return { miejsca, kolory };
}

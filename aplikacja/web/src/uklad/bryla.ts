/** Pręty jako bryły, wygięte razem i pokolorowane tym, jak pracują. Kamera, siatka i podpisy należą do rysunku, tutaj są tylko pręty i cokoły. */
import { zapamietajRysunek } from '../scena/plotna.ts';
import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, HemisphereLight, type LineSegments, Matrix4, Mesh, MeshLambertMaterial, OrthographicCamera, Scene, ShapeUtils, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { geometriaPrzekroju, type Przekroj } from '@strzemie/silnik';
import { osiePreta, wiersz, type Pret, type PrzekrojUkladu, type Uklad } from '@strzemie/uklady';
import { naHex } from '../ui/kolor.ts';
import { osieKamery, type Kamera } from '../kamera/rzut.ts';
import { gabaryt, jestPionowy, konce, maPrzegub, wWezle } from '@strzemie/edycja/uklad';
import { obrysProfilu } from '@strzemie/edycja/profil-stalowy';
import { jestSciana, wiezyZnaku } from '@strzemie/edycja/podpory';

/** Na ile części dzieli się pręt, żeby jego ugięcie było gładkie. */
export const CZESCI = 16;

export interface WygladPreta {
  /** Przesunięcie osi w `CZESCI + 1` miejscach, m, już powiększone. null = pręt jest prosty. */
  przesuniecie: Float32Array | null;
  /** Kolor w tych samych miejscach, od 0 do 1, albo jeden dla całego pręta. */
  kolor: (t: number) => string;
}

export interface Bryla {
  /** @param blade pręt, który zostaje, gdy reszta blednie. @param zCokolami z boku miejsce cokołu zajmuje znak podpory */
  zbuduj(u: Uklad, wyglad: (p: Pret, nr: number) => WygladPreta, blade: string | null, zCokolami: boolean): void;
  rysuj(k: Kamera): void;
  rozmiar(szer: number, wys: number): void;
  zwolnij(): void;
}

const BOKI_KOLA = 24;
/** Obrys przekroju wokół jego środka, m: w bok i w górę. */
function obrys(s: PrzekrojUkladu): [number, number][] {
  if (s.rodzaj === 'ksztalt') return obrysKsztaltu(s.ksztalt);
  if (s.rodzaj === 'kolo') return Array.from({ length: BOKI_KOLA }, (_, i) => [Math.sin((-2 * Math.PI * i) / BOKI_KOLA) * (s.srednica / 2000), Math.cos((-2 * Math.PI * i) / BOKI_KOLA) * (s.srednica / 2000)]);

  const zTablic = obrysProfilu(s);

  if (zTablic) return zTablic;

  const [h, b] = [gabaryt(s).h / 2000, gabaryt(s).b / 2000];
  return [[-b, -h], [b, -h], [b, h], [-b, h]];
}
const obrysy = new WeakMap<Przekroj, [number, number][]>();
function obrysKsztaltu(p: Przekroj): [number, number][] {
  let o = obrysy.get(p);
  if (!o) {
    // Oś pręta przechodzi przez środek ciężkości.
    const g = geometriaPrzekroju(p);
    obrysy.set(p, (o = g.obrys.map(({ y, z }): [number, number] => [(z - g.zc) / 1000, (y - g.yc) / 1000])));
  }
  return o;
}

const barwy = new Map<string, [number, number, number]>();
/** Mieszanina dwóch tokenów, liniowo dla karty graficznej. */
export function mieszanka(a: string, b: string, t: number): string {
  return `${a}|${b}|${Math.round(t * 32) / 32}`;
}
export function barwa(opis: string): [number, number, number] {
  let c = barwy.get(opis);
  if (!c) {
    const [a, b, t] = opis.split('|');
    const kolor = new Color().setStyle(naHex(a!), SRGBColorSpace);
    if (b) kolor.lerp(new Color().setStyle(naHex(b), SRGBColorSpace), Number(t));
    barwy.set(opis, (c = [kolor.r, kolor.g, kolor.b]));
  }
  return c;
}

export interface Scena3d {
  scena: Scene;
  rysuj(k: Kamera): void;
  rozmiar(szer: number, wys: number): void;
  zwolnij(): void;
}

/** Światło i kamera z rzutem równoległym, wspólne dla każdej konstrukcji. null = przeglądarka nie daje karty graficznej. Zostaje wtedy rysunek kreskami. */
export function utworzScene(plotno: HTMLCanvasElement): Scena3d | null {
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
  let [szer, wys] = [1, 1];
  return {
    scena,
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
    zwolnij: () => karta.dispose(),
  };
}

export function utworzBryle(plotno: HTMLCanvasElement): Bryla | null {
  const rysunek = utworzScene(plotno);
  if (!rysunek) return null;
  const siatka = (kolory: boolean) => {
    const m = new Mesh(new BufferGeometry(), new MeshLambertMaterial({ vertexColors: kolory, side: DoubleSide }));
    m.frustumCulled = false;
    rysunek.scena.add(m);
    return m;
  };
  const [prety, reszta] = [siatka(true), siatka(true)];
  reszta.material.transparent = true;
  reszta.material.opacity = 0.15;

  return {
    zbuduj(u, wyglad, blade, zCokolami) {
      const [pelne, przygaszone]: [Bufor, Bufor] = [nowyBufor(), nowyBufor()];
      const przekroje = new Map(u.przekroje.map((s) => [s.id, s]));
      u.prety.forEach((p, nr) => pretDo(blade !== null && blade !== p.id ? przygaszone : pelne, u, p, przekroje.get(p.przekroj)!, wyglad(p, nr)));
      if (blade === null && zCokolami) cokoly(pelne, u);
      wstaw(prety, pelne);
      wstaw(reszta, przygaszone);
    },
    rysuj: rysunek.rysuj,
    rozmiar: rysunek.rozmiar,
    zwolnij() {
      for (const m of [prety, reszta]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      rysunek.zwolnij();
    },
  };
}

/** Podmienia kształt siatki. Każdy trójkąt ma własną normalną, więc krawędzie są ostre. */
export function wstaw(m: Mesh, b: Bufor): void {
  m.geometry.dispose();
  m.geometry = new BufferGeometry();
  m.geometry.setAttribute('position', new BufferAttribute(Float32Array.from(b.miejsca), 3));
  m.geometry.setAttribute('color', new BufferAttribute(Float32Array.from(b.kolory), 3));

  if (b.normalne) m.geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(b.normalne), 3));
  else m.geometry.computeVertexNormals();
}

export function wstawLinie(l: LineSegments, { miejsca, kolory }: Bufor): void {
  l.geometry.dispose();
  l.geometry = new BufferGeometry();
  l.geometry.setAttribute('position', new BufferAttribute(Float32Array.from(miejsca), 3));
  l.geometry.setAttribute('color', new BufferAttribute(Float32Array.from(kolory), 3));
}

export const wypelnij = (brzeg: readonly (readonly [number, number])[]): Trojka[] => ShapeUtils.triangulateShape(brzeg.map(([x, y]) => new Vector2(x, y)), []) as Trojka[];

export interface Bufor {
  miejsca: number[];
  kolory: number[];
  normalne?: number[];
}
export const nowyBufor = (): Bufor => ({ miejsca: [], kolory: [] });
export type Trojka = [number, number, number];
export function trojkat({ miejsca, kolory }: Bufor, a: Trojka, b: Trojka, c: Trojka, ka: Trojka, kb: Trojka, kc: Trojka): void {
  miejsca.push(...a, ...b, ...c);
  kolory.push(...ka, ...kb, ...kc);
}

/** Trochę mniej niż do ściany sąsiada, żeby czoło pręta schowało się w nim, a nie leżało na jego ścianie. */
const POD_SCIANA = 0.98;
/**
 * O ile pręt sięga za węzeł, żeby naroże było pełne, a nie wycięte: tym dalej, im ostrzej skręca następny pręt. Słup kończy się w osi rygla,
 * a z dwóch rygli przechodzi wyższy i niższy chowa się w nim.
 */
function zaWezel(u: Uklad, p: Pret, id: string, s: ReadonlyMap<string, PrzekrojUkladu>): number {
  if (maPrzegub(p, p.od === id ? 'od' : 'do') || jestPionowy(...konce(u, p))) return 0;
  const doSasiada = (q: Pret): Trojka => {
    const [a, b] = konce(u, q);
    const [w, z] = a.id === id ? [a, b] : [b, a];
    const L = Math.hypot(z.x - w.x, z.y - w.y, z.z - w.z);
    return [(z.x - w.x) / L, (z.y - w.y) / L, (z.z - w.z) / L];
  };
  const wymiary = (q: Pret): [number, number] => { const o = obrys(s.get(q.przekroj)!); return [Math.max(...o.map((k) => k[1])) * 2, Math.max(...o.map((k) => k[0])) * 2]; };
  const [d, h] = [doSasiada(p), wymiary(p)[0]];
  const chowaSie = new Set<string>();
  const siega = wWezle(u, id).filter((q) => q !== p && !maPrzegub(q, q.od === id ? 'od' : 'do')).map((q) => {
    const { osie } = osiePreta(...konce(u, q), q.obrot);
    const [y, z] = [wiersz(osie, 1), wiersz(osie, 2)];
    const [hq, bq] = wymiary(q);
    const rzut = (o: readonly number[]) => Math.abs(d[0] * o[0]! + d[1] * o[1]! + d[2] * o[2]!);
    const e = doSasiada(q);
    const cos = Math.min(Math.max(-(d[0] * e[0] + d[1] * e[1] + d[2] * e[2]), -1), 1);
    if (!jestPionowy(...konce(u, q)) && Math.abs(cos) < 0.7 && (hq > h || (hq === h && u.prety.indexOf(q) < u.prety.indexOf(p)))) chowaSie.add(q.id);
    return ((hq * rzut(y) + bq * rzut(z)) / 2) * POD_SCIANA * Math.min(1, Math.tan(Math.acos(cos) / 2));
  });
  return siega.length === 0 ? 0 : chowaSie.size > 0 ? Math.min(...siega) : Math.max(...siega);
}

function pretDo(b: Bufor, u: Uklad, p: Pret, s: PrzekrojUkladu, { przesuniecie, kolor }: WygladPreta): void {
  const [A, B] = konce(u, p);
  const { L, osie } = osiePreta(A, B, p.obrot);
  const [ex, ey, ez] = [wiersz(osie, 0), wiersz(osie, 1), wiersz(osie, 2)];
  // Słup jest o włos węższy, więc w narożu jego ściana nie leży dokładnie na ścianie rygla i obie nie migoczą.
  const wezszy = jestPionowy(A, B) ? 0.99 : 1;
  const o = obrys(s);
  const przekroje = new Map(u.przekroje.map((q) => [q.id, q]));
  const [przed, za] = [zaWezel(u, p, p.od, przekroje), zaWezel(u, p, p.do, przekroje)];
  const miejsca = przesuniecie ? Array.from({ length: CZESCI + 1 }, (_, i) => i / CZESCI) : [0, 0.25, 0.5, 0.75, 1];
  const pierscien = (t: number, i: number, wydluz: number): Trojka[] => o.map(([z, y]) => [0, 1, 2].map((k) =>
    [A.x, A.y, A.z][k]! + ex[k]! * (L * t + wydluz) + ey[k]! * y + ez[k]! * z * wezszy + (przesuniecie ? przesuniecie[3 * i + k]! : 0)) as Trojka);
  const pierscienie = miejsca.map((t, i) => pierscien(t, i, i === 0 ? -przed : i === miejsca.length - 1 ? za : 0));
  const barwyMiejsc = miejsca.map((t) => barwa(kolor(t)));
  for (let i = 1; i < pierscienie.length; i++) {
    const [r, q, kr, kq] = [pierscienie[i - 1]!, pierscienie[i]!, barwyMiejsc[i - 1]!, barwyMiejsc[i]!];
    for (let j = 0; j < o.length; j++) {
      const n = (j + 1) % o.length;
      trojkat(b, r[j]!, r[n]!, q[n]!, kr, kr, kq);
      trojkat(b, r[j]!, q[n]!, q[j]!, kr, kq, kq);
    }
  }
  const denko = wypelnij(o);
  for (const i of [0, pierscienie.length - 1]) for (const [x, y, z] of denko) trojkat(b, pierscienie[i]![x]!, pierscienie[i]![y]!, pierscienie[i]![z]!, barwyMiejsc[i]!, barwyMiejsc[i]!, barwyMiejsc[i]!);
}

/** Szare cokoły pod słupami. Z boku ich miejsce zajmuje znak podpory. */
function cokoly(b: Bufor, u: Uklad): void {
  const szary = barwa(mieszanka('var(--tekst)', 'var(--tlo)', 0.75));
  for (const w of u.wezly) {
    const slup = wWezle(u, w.id).find((p) => jestPionowy(...konce(u, p)));
    if (!w.podpora || w.podpora.obrot || !slup || w.y > Math.min(...konce(u, slup).map((q) => q.y)) + 1e-6) continue;
    const [a, h] = [0.3, 0.3];
    const gora = w.y - (jestSciana(wiezyZnaku(w.podpora)) ? 0 : 0.02);
    const rog = (sx: number, sy: number, sz: number): Trojka => [w.x + sx * a, gora - (sy > 0 ? 0 : h), w.z + sz * a];
    for (const [p, q, r, s] of [
      [rog(-1, 1, 1), rog(1, 1, 1), rog(1, 1, -1), rog(-1, 1, -1)], [rog(-1, 0, 1), rog(1, 0, 1), rog(1, 1, 1), rog(-1, 1, 1)], [rog(1, 0, 1), rog(1, 0, -1), rog(1, 1, -1), rog(1, 1, 1)],
      [rog(1, 0, -1), rog(-1, 0, -1), rog(-1, 1, -1), rog(1, 1, -1)], [rog(-1, 0, -1), rog(-1, 0, 1), rog(-1, 1, 1), rog(-1, 1, -1)],
    ] as [Trojka, Trojka, Trojka, Trojka][]) {
      trojkat(b, p, q, r, szary, szary, szary);
      trojkat(b, p, r, s, szary, szary, szary);
    }
  }
}

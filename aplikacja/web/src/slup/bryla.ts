/** Słup w przestrzeni: przezroczysty beton, w nim pręty i strzemiona, pod nim cokół. Kamera i podpisy należą do ekranu. */
import { zapamietajRysunek } from '../scena/plotna.ts';
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, HemisphereLight, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, PlaneGeometry, Scene,
  SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import type { GeometriaSlupa, PrzekrojSlupa, ZbrojenieSlupa } from '@strzemie/silnik';
import { wiersz } from '@strzemie/uklady';
import { osieKamery, type Kamera } from '../uklad/kamera.ts';
import { naHex } from '../ui/kolor.ts';
import { CZESCI } from './ksztalt.ts';

type Trojka = readonly [number, number, number];

/** Kawałek pręta ramy, który dochodzi do słupa, od osi słupa na zewnątrz, m. */
export interface Sasiad {
  od: Trojka;
  do: Trojka;
  h: number;
  b: number;
}
/** Co trzyma koniec słupa: blok, w którym słup jest zamurowany, albo przegub. */
export type Oparcie = 'blok' | 'przegub' | 'plyta' | null;

export interface OpisBryly {
  /** Dolny koniec osi słupa i jego wysokość, m. */
  dol: Trojka;
  L: number;
  osie: Float64Array;
  przekroj: PrzekrojSlupa;
  geometria: GeometriaSlupa;
  zbrojenie: ZbrojenieSlupa;
  /** Przesunięcia osi w `CZESCI + 1` miejscach, m, już powiększone. */
  przesuniecie: Float32Array;
  /** Kolor betonu na wysokości t od 0 do 1: dwa tokeny i ile drugiego. */
  kolor: (t: number) => readonly [string, string, number];
  naDole: Oparcie;
  naGorze: Oparcie;
  sasiedzi: readonly Sasiad[];
}

export interface BrylaSlupa {
  zbuduj(o: OpisBryly): void;
  rysuj(k: Kamera): void;
  rozmiar(szer: number, wys: number): void;
  zwolnij(): void;
}

const barwy = new Map<string, Color>();
function barwa(a: string, b = a, t = 0): Color {
  const klucz = `${a}|${b}|${Math.round(t * 64)}`;
  let c = barwy.get(klucz);
  if (!c) barwy.set(klucz, (c = new Color().setStyle(naHex(a), SRGBColorSpace).lerp(new Color().setStyle(naHex(b), SRGBColorSpace), Math.round(t * 64) / 64)));
  return c;
}

interface Bufor { miejsca: number[]; kolory: number[] }
const bufor = (): Bufor => ({ miejsca: [], kolory: [] });
function czworokat(b: Bufor, p: Trojka, q: Trojka, r: Trojka, s: Trojka, kp: Color, kr = kp): void {
  b.miejsca.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (const k of [kp, kp, kr, kp, kr, kr]) b.kolory.push(k.r, k.g, k.b);
}
const plus = (a: Trojka, v: Trojka, k = 1): Trojka => [a[0] + v[0] * k, a[1] + v[1] * k, a[2] + v[2] * k];
const ileZ = (a: Trojka, b: Trojka): Trojka => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const wektorowy = (a: Trojka, b: Trojka): Trojka => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function jednostkowy(v: Trojka): Trojka { const d = Math.hypot(...v) || 1; return [v[0] / d, v[1] / d, v[2] / d]; }

/** Prostopadłościan między dwoma punktami. */
function belka(b: Bufor, od: Trojka, dokad: Trojka, gora: Trojka, h: number, w: number, kolor: Color): void {
  const wzdluz = jednostkowy(ileZ(od, dokad));
  const bok = jednostkowy(wektorowy(wzdluz, gora));
  const wGore = wektorowy(bok, wzdluz);
  const rogi = (p: Trojka) => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]) => plus(plus(p, bok, (s * w) / 2), wGore, (t * h) / 2));
  const [A, B] = [rogi(od), rogi(dokad)];
  for (let i = 0; i < 4; i++) czworokat(b, A[i]!, A[(i + 1) % 4]!, B[(i + 1) % 4]!, B[i]!, kolor);
  czworokat(b, A[3]!, A[2]!, A[1]!, A[0]!, kolor);
  czworokat(b, B[0]!, B[1]!, B[2]!, B[3]!, kolor);
}
const klocek = (b: Bufor, srodekGory: Trojka, a: number, h: number, kolor: Color): void => belka(b, plus(srodekGory, [0, -h, 0]), srodekGory, [0, 0, 1], a, a, kolor);

const BOKI_KOLA = 32;
/** Obrys betonu w osiach przekroju, m: na wysokości h i na szerokości b, od środka. */
const obrys = (p: PrzekrojSlupa): [number, number][] => (p.ksztalt === 'kolo'
  ? Array.from({ length: BOKI_KOLA }, (_, i) => [(p.srednica / 2000) * Math.cos((2 * Math.PI * i) / BOKI_KOLA), (p.srednica / 2000) * Math.sin((2 * Math.PI * i) / BOKI_KOLA)])
  : [[-p.h / 2000, -p.b / 2000], [p.h / 2000, -p.b / 2000], [p.h / 2000, p.b / 2000], [-p.h / 2000, p.b / 2000]]);

const BOKI_PRETA = 8;

/** null = przeglądarka nie daje karty graficznej. */
export function utworzBryle(plotno: HTMLCanvasElement): BrylaSlupa | null {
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

  const siatka = (kolejnosc: number, krycie = 1) => {
    const m = new Mesh(new BufferGeometry(), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, transparent: krycie < 1, opacity: krycie, depthWrite: krycie === 1 }));
    m.frustumCulled = false;
    m.renderOrder = kolejnosc;
    scena.add(m);
    return m;
  };
  const [pelne, sasiedzi, beton] = [siatka(1), siatka(2, 0.35), siatka(3, 0.55)];
  const krawedzie = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: barwa('var(--dane-3)'), transparent: true, opacity: 0.55 }));
  krawedzie.frustumCulled = false;
  krawedzie.renderOrder = 4;
  scena.add(krawedzie);
  const cien = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: plamaCienia(), transparent: true, depthWrite: false }));
  cien.rotation.x = -Math.PI / 2;
  cien.renderOrder = 0;
  scena.add(cien);
  let [szer, wys] = [1, 1];

  const wstaw = (m: Mesh | LineSegments, { miejsca, kolory }: Bufor): void => {
    m.geometry.dispose();
    m.geometry = new BufferGeometry();
    m.geometry.setAttribute('position', new BufferAttribute(Float32Array.from(miejsca), 3));
    if (kolory.length > 0) m.geometry.setAttribute('color', new BufferAttribute(Float32Array.from(kolory), 3));
    if (m instanceof Mesh) m.geometry.computeVertexNormals();
  };

  return {
    zbuduj(o) {
      const { dol, L, przesuniecie, geometria, zbrojenie } = o;
      const [ex, ey, ez] = [wiersz(o.osie, 0), wiersz(o.osie, 1), wiersz(o.osie, 2)] as unknown as [Trojka, Trojka, Trojka];
      /** Punkt przekroju na wysokości t: y wzdłuż h, z wzdłuż b, m od osi. */
      const w = (t: number, y: number, z: number): Trojka => {
        const s = Math.min(Math.max(t, 0), 1) * CZESCI;
        const i = Math.min(Math.floor(s), CZESCI - 1);
        const d = (os: 0 | 1 | 2) => przesuniecie[3 * i + os]! + (przesuniecie[3 * i + 3 + os]! - przesuniecie[3 * i + os]!) * (s - i);
        return [dol[0] + ex[0] * L * t + ey[0] * y + ez[0] * z + d(0), dol[1] + ex[1] * L * t + ey[1] * y + ez[1] * z + d(1), dol[2] + ex[2] * L * t + ey[2] * y + ez[2] * z + d(2)];
      };
      const [stale, betonowe, linie, obok] = [bufor(), bufor(), bufor(), bufor()];

      const brzeg = obrys(o.przekroj);
      for (let i = 0; i < CZESCI; i++) {
        const [t, u] = [i / CZESCI, (i + 1) / CZESCI];
        const [kt, ku] = [barwa(...o.kolor(t)), barwa(...o.kolor(u))];
        for (let j = 0; j < brzeg.length; j++) {
          const [a, b] = [brzeg[j]!, brzeg[(j + 1) % brzeg.length]!];
          czworokat(betonowe, w(t, ...a), w(t, ...b), w(u, ...b), w(u, ...a), kt, ku);
        }
        if (o.przekroj.ksztalt === 'prostokat') for (const q of brzeg) linie.miejsca.push(...w(t, ...q), ...w(u, ...q));
      }
      for (const t of [0, 1]) {
        for (let j = 0; j < brzeg.length; j++) {
          const [a, b] = [brzeg[j]!, brzeg[(j + 1) % brzeg.length]!];
          czworokat(betonowe, w(t, 0, 0), w(t, ...a), w(t, ...b), w(t, 0, 0), barwa(...o.kolor(t)));
          linie.miejsca.push(...w(t, ...a), ...w(t, ...b));
        }
      }

      const stal = barwa('var(--tekst)', 'var(--tlo)', 0.3);
      for (const p of geometria.prety) {
        // Cieńszy niż na ekranie widać pręt gubiłby się w betonie, więc na obrazie ma co najmniej 8 mm promienia.
        const [y, z, r] = [(p.y - geometria.h / 2) / 1000, p.z / 1000, Math.max(p.srednica / 2, 8) / 1000];
        const kolo = Array.from({ length: BOKI_PRETA }, (_, i): [number, number] => [r * Math.cos((2 * Math.PI * i) / BOKI_PRETA), r * Math.sin((2 * Math.PI * i) / BOKI_PRETA)]);
        for (let i = 0; i < CZESCI; i++) {
          const [t, u] = [0.004 + (0.992 * i) / CZESCI, 0.004 + (0.992 * (i + 1)) / CZESCI];
          kolo.forEach(([a, b], j) => { const [c, d] = kolo[(j + 1) % BOKI_PRETA]!; czworokat(stale, w(t, y + a, z + b), w(t, y + c, z + d), w(u, y + c, z + d), w(u, y + a, z + b), stal); });
        }
      }

      const strzemie = barwa('var(--tekst-2)');
      const { srednica: fi, rozstaw, rozstawPrzyKoncach, odcinekPrzyKoncach } = zbrojenie.strzemiona;
      const odKrawedzi = (zbrojenie.otulina + fi / 2) / 1000;
      const petla = o.przekroj.ksztalt === 'kolo'
        ? brzeg.map(([y, z]): [number, number] => { const k = 1 - odKrawedzi / (geometria.h / 2000); return [y * k, z * k]; })
        : brzeg.map(([y, z]): [number, number] => [y - Math.sign(y) * odKrawedzi, z - Math.sign(z) * odKrawedzi]);
      const g = Math.max(fi, 8) / 1000;
      for (const x of miejscaStrzemion(L * 1000, rozstaw, rozstawPrzyKoncach, odcinekPrzyKoncach ?? Math.max(geometria.h, geometria.b))) {
        const t = x / 1000 / L;
        petla.forEach((p, j) => { const [a, b] = [w(t, ...p), w(t, ...petla[(j + 1) % petla.length]!)]; belka(stale, a, b, [0, 1, 0], g, g, strzemie); });
      }

      const szary = barwa('var(--tekst)', 'var(--tlo)', 0.75);
      const a = Math.max(0.55, (2 * Math.max(geometria.h, geometria.b)) / 1000);
      let podloga = dol[1];
      if (o.naDole) {
        const przegub = o.naDole === 'przegub';
        const goraBloku: Trojka = [dol[0], dol[1] - (przegub ? 0.1 : 0), dol[2]];
        klocek(stale, goraBloku, a, 0.32, szary);
        // Sworzeń: słup może się na nim obrócić.
        if (przegub) kula(stale, [dol[0], dol[1] - 0.05, dol[2]], 0.055, barwa('var(--tekst-2)'));
        podloga = goraBloku[1] - 0.32;
      }
      const glowica = w(1, 0, 0);
      if (o.naGorze === 'blok') klocek(obok, plus(glowica, [0, 0.3, 0]), a, 0.3, szary);
      if (o.naGorze === 'plyta') klocek(obok, plus([dol[0] + ex[0] * L, dol[1] + ex[1] * L, dol[2] + ex[2] * L], [0, 0.02, 0]), 1.9 * a, 0.12, szary);
      for (const q of o.sasiedzi) belka(obok, q.od, q.do, Math.abs(ileZ(q.od, q.do)[1]) > 0.5 * Math.hypot(...ileZ(q.od, q.do)) ? [1, 0, 0] : [0, 1, 0], q.h, q.b, szary);

      wstaw(pelne, stale);
      wstaw(sasiedzi, obok);
      wstaw(beton, betonowe);
      wstaw(krawedzie, linie);
      cien.visible = o.naDole !== null;
      cien.position.set(dol[0], podloga - 0.01, dol[2]);
      cien.scale.setScalar(4.2 * a);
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
      for (const m of [pelne, sasiedzi, beton, krawedzie, cien]) {
        m.geometry.dispose();
        (m.material as MeshLambertMaterial).dispose();
      }
      cien.material.map?.dispose();
      karta.dispose();
    },
  };
}

function kula(b: Bufor, [x, y, z]: Trojka, r: number, kolor: Color): void {
  const p = (i: number, j: number): Trojka => { const [f, t] = [(Math.PI * i) / 6, (2 * Math.PI * j) / 10]; return [x + r * Math.sin(f) * Math.cos(t), y + r * Math.cos(f), z + r * Math.sin(f) * Math.sin(t)]; };
  for (let i = 0; i < 6; i++) for (let j = 0; j < 10; j++) czworokat(b, p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), kolor);
}

/** Poziomy strzemion od dołu, mm: gęściej na obu końcach. */
export function miejscaStrzemion(L: number, rozstaw: number, przyKoncach: number, odcinek: number): number[] {
  const START = 50;
  const wynik: number[] = [];
  const gesto = Math.min(odcinek, L / 2 - START);
  for (let x = START; x <= START + gesto + 1e-6; x += przyKoncach) wynik.push(x);
  const [od, dokad] = [wynik.at(-1)!, L - wynik.at(-1)!];
  const ile = Math.ceil((dokad - od) / rozstaw - 1e-6);
  const srodek = Array.from({ length: Math.max(ile - 1, 0) }, (_, i) => od + ((dokad - od) * (i + 1)) / ile);
  return [...wynik, ...srodek, ...wynik.map((x) => L - x).reverse()];
}

/** Miękki cień pod cokołem, ten sam pomysł co pod belką. */
function plamaCienia(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const { r, g: zielony, b } = barwa('var(--tekst)').clone().convertLinearToSRGB();
  const obraz = g.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const d = Math.hypot((i % 128) - 63.5, Math.floor(i / 128) - 63.5) / 64;
    obraz.data.set([r * 255, zielony * 255, b * 255, 255 * 0.2 * Math.max(0, 1 - d) ** 2], 4 * i);
  }
  g.putImageData(obraz, 0, 0);
  return new CanvasTexture(c);
}

/** Elementy stropu jako bryły z krawędziami. Kamera i podpisy należą do rysunku, tutaj jest tylko beton i ściany. */
import { zapamietajRysunek } from '../scena/plotna.ts';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DirectionalLight, DoubleSide, EdgesGeometry, HemisphereLight, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshLambertMaterial,
  OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { barwa } from '../uklad/bryla.ts';
import { osieKamery, type Kamera } from '../uklad/kamera.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import type { Bryly } from './geometria.ts';

export interface RysunekBryl {
  /** @param kolor opis koloru z `mieszanka` */
  zbuduj(b: Bryly, wyglad: { kolor: (klucz: string) => string; plyta: number; sciany: boolean }): void;
  rysuj(k: Kamera): void;
  rozmiar(szer: number, wys: number): void;
  zwolnij(): void;
}

const PUDLO = new BoxGeometry(1, 1, 1).toNonIndexed();
const WALEC = new CylinderGeometry(0.5, 0.5, 1, 28).toNonIndexed();
const KRAWEDZIE_PUDLA = new EdgesGeometry(new BoxGeometry(1, 1, 1));
const KRAWEDZIE_WALCA = new EdgesGeometry(new CylinderGeometry(0.5, 0.5, 1, 28), 40);

interface Bufor {
  miejsca: number[];
  normalne: number[];
  kolory: number[];
}
const nowy = (): Bufor => ({ miejsca: [], normalne: [], kolory: [] });

/** Bryła wzorcowa rozciągnięta między dwa naroża. */
function dodaj(b: Bufor, wzor: BufferGeometry, od: Punkt, dokad: Punkt, kolor: readonly number[]): void {
  const p = wzor.getAttribute('position');
  const n = wzor.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    b.miejsca.push((od.x + dokad.x) / 2 + p.getX(i) * (dokad.x - od.x), (od.y + dokad.y) / 2 + p.getY(i) * (dokad.y - od.y), (od.z + dokad.z) / 2 + p.getZ(i) * (dokad.z - od.z));
    if (n) b.normalne.push(n.getX(i), n.getY(i), n.getZ(i));
    b.kolory.push(...kolor);
  }
}

/** null = przeglądarka nie daje karty graficznej. Zostają wtedy linie, siły i liczby. */
export function utworzRysunek(plotno: HTMLCanvasElement): RysunekBryl | null {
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

  const material = (krycie: number) => new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, transparent: krycie < 1, opacity: krycie, depthWrite: krycie === 1 });
  const kreska = (krycie: number) => new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: krycie });
  // Płyta i ściany są przejrzyste, bo pod nimi i za nimi jest to, na co się patrzy.
  const warstwa = (krycie: number, linie: number, kolejnosc: number) => {
    const [m, l] = [new Mesh(new BufferGeometry(), material(krycie)), new LineSegments(new BufferGeometry(), kreska(linie))];
    for (const o of [m, l]) {
      o.frustumCulled = false;
      o.renderOrder = kolejnosc;
      scena.add(o);
    }
    return { m, l };
  };
  const [pelne, sciany, plyta] = [warstwa(1, 0.5, 0), warstwa(0.05, 0.15, 1), warstwa(0.5, 0.5, 2)];
  const wszystkie = [pelne, sciany, plyta];
  let [szer, wys] = [1, 1];

  const wstaw = (o: Mesh | LineSegments, b: Bufor) => {
    o.geometry.dispose();
    o.geometry = new BufferGeometry();
    o.geometry.setAttribute('position', new BufferAttribute(Float32Array.from(b.miejsca), 3));
    o.geometry.setAttribute('color', new BufferAttribute(Float32Array.from(b.kolory), 3));
    if (b.normalne.length > 0) o.geometry.setAttribute('normal', new BufferAttribute(Float32Array.from(b.normalne), 3));
  };

  return {
    zbuduj(b, wyglad) {
      const bufory = wszystkie.map(() => ({ bok: nowy(), linie: nowy() }));
      const atrament = barwa('var(--tekst)');
      for (const e of b.elementy) {
        const q = bufory[e.rodzaj === 'plyta' ? 2 : 0]!;
        dodaj(q.bok, e.walec ? WALEC : PUDLO, e.od, e.do, barwa(wyglad.kolor(e.klucz)));
        dodaj(q.linie, e.walec ? KRAWEDZIE_WALCA : KRAWEDZIE_PUDLA, e.od, e.do, atrament);
      }
      if (wyglad.sciany) for (const s of b.sciany) { dodaj(bufory[1]!.bok, PUDLO, s.od, s.do, atrament); dodaj(bufory[1]!.linie, KRAWEDZIE_PUDLA, s.od, s.do, atrament); }
      wszystkie.forEach((w, i) => { wstaw(w.m, bufory[i]!.bok); wstaw(w.l, bufory[i]!.linie); });
      plyta.m.material.opacity = wyglad.plyta;
      plyta.m.visible = wyglad.plyta > 0;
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
      for (const { m, l } of wszystkie) for (const o of [m, l]) { o.geometry.dispose(); (o.material as MeshLambertMaterial | LineBasicMaterial).dispose(); }
      karta.dispose();
    },
  };
}

/** Belka, która pękła: obiekty sceny z gotowym ruchem. Ustawienie chwili zmienia kilkanaście liczb na karcie graficznej i nic poza tym. */
import {
  BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, LineSegments, type Material, Matrix4, Mesh, PlaneGeometry, Quaternion, type Ray, ShaderMaterial, Vector3,
} from 'three';
import {
  ksztaltyCzesci, polozenieOdlamka, srodekPekniecia, szerokoscSrodnikow, type Model, type PolaStanu, type PrzebiegZniszczenia,
} from '@strzemie/silnik';
import { wMiejscu } from './pola.ts';
import { CIEN_KAWALKA_F, CIEN_KAWALKA_V, LINIE_ROZPADU_V, NAJWIECEJ_CZESCI, PEKNIECIE_F, PEKNIECIE_V, PROBKI_CZESCI } from './rozpad-shadery.ts';
import { ciecia, type Ciecia, type GotowaSiatka, type SiatkiRozpadu } from './rozpad-siatki.ts';
import { wstegiRys, type Rysa } from './rysy.ts';
import { BEZ_CIECIA, NAJWIECEJ_BRYL_CIENIA, type Zasoby } from './shadery.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';
import { daneTekstury } from './dane-tekstury.ts';

export interface Rozpad {
  grupa: Group;
  /** Ustawia chwilę: prawdziwy czas od pęknięcia, s. */
  ustaw(t: number): void;
  /** Gdzie jest teraz punkt, który w prostej belce był w `p`. */
  punkt(p: Vector3, wynik?: Vector3): Vector3;
  /** Czy obciążenie w miejscu `x` jeszcze leży na belce. */
  trzymaSie(x: number): boolean;
  /** Miejsce na belce pod promieniem, m. */
  traf(promien: Ray): number | null;
  zwolnij(): void;
}

function geometria({ atrybuty, indeksy }: GotowaSiatka): BufferGeometry {
  const g = new BufferGeometry();
  for (const [nazwa, { skladowe, dane }] of Object.entries(atrybuty)) g.setAttribute(nazwa, new BufferAttribute(dane, skladowe));
  if (indeksy.length > 0) g.setIndex(new BufferAttribute(indeksy, 1));
  return g;
}

/** Rysy razem z numerem części, na której leżą. Trójkąt rozpięty między dwiema częściami rozciągnąłby się w szparze, więc go nie ma. */
function geometriaRys(model: Model, rysy: readonly Rysa[], pola: PolaStanu, { czescW }: Ciecia): BufferGeometry {
  const w = wstegiRys(model, rysy, (r) => (wMiejscu(pola, ({ sily }) => (r.rodzaj === 'spiralna' ? sily.T : sily.V), r.x) < 0 ? -1 : 1));
  const czesc = Float32Array.from({ length: w.aRysa.length / 4 }, (_, i) => czescW(element(w.aRysa, 4 * i) + element(w.position, 3 * i), element(w.position, 3 * i + 1), element(w.position, 3 * i + 2)));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(w.position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(w.normal, 3));
  g.setAttribute('aKier', new Float32BufferAttribute(w.aKier, 3));
  g.setAttribute('aRysa', new Float32BufferAttribute(w.aRysa, 4));
  g.setAttribute('aCzesc', new Float32BufferAttribute(czesc, 1));
  const indeksy: number[] = [];
  for (let i = 0; i < w.indeksy.length; i += 3) {
    const [a, b, c] = [element(w.indeksy, i), element(w.indeksy, i + 1), element(w.indeksy, i + 2)];
    if (czesc[a] === czesc[b] && czesc[b] === czesc[c]) indeksy.push(a, b, c);
  }
  g.setIndex(indeksy);
  return g;
}

/** Rysa, która stała się pęknięciem, ma już własny zarys. Druga obok wyglądałaby jak jej cień. W szczelinie połączenia nie ma betonu, więc i rys. */
function bezPekniec(rysy: readonly Rysa[], { pekniecia, polaczenia }: PrzebiegZniszczenia, h: number): Rysa[] {
  return rysy.filter((r) => !polaczenia.some((g) => r.x > g.od && r.x < g.do)).filter((r) => r.rodzaj === 'krotka' || !pekniecia.some((q) => q.t !== null && Math.abs(q.x - r.x) < (q.ksztalt === 'poprzeczne' ? 0.12 : 0.5) * h));
}

export interface MaterialyRozpadu {
  pekniecie: ShaderMaterial;
  cien: ShaderMaterial;
}

/** Materiały samego pokazu, z tymi samymi liczbami i funkcjami ruchu co krawędzie pękniętej belki. */
export function materialyRozpadu({ uniformy, rozpad: { krawedzie } }: Zasoby): MaterialyRozpadu {
  const wspolne = { transparent: true, depthWrite: false, side: DoubleSide };
  const ruch = krawedzie.vertexShader.slice(0, krawedzie.vertexShader.indexOf(LINIE_ROZPADU_V));
  return {
    pekniecie: new ShaderMaterial({ ...wspolne, uniforms: krawedzie.uniforms, vertexShader: ruch + PEKNIECIE_V, fragmentShader: PEKNIECIE_F }),
    cien: new ShaderMaterial({ ...wspolne, uniforms: { uCien: uniformy.uCien, uPodloga: { value: 0 } }, vertexShader: CIEN_KAWALKA_V, fragmentShader: CIEN_KAWALKA_F }),
  };
}

export function utworzRozpad({ uniformy: u, ksztalt, rozpad: m }: Zasoby, wlasne: MaterialyRozpadu, model: Model, p: PrzebiegZniszczenia, siatki: SiatkiRozpadu, pola: PolaStanu, rysy: readonly Rysa[]): Rozpad {
  const h = model.geometria.h / 1000;
  const L = model.projekt.belka.dlugosc;
  const yc = model.geometria.yc / 1000;
  const grupa = new Group();
  const zwalniane: BufferGeometry[] = [];
  const dodaj = <T extends Mesh | LineSegments>(o: T, porzadek: number): T => {
    o.frustumCulled = false;
    o.renderOrder = porzadek;
    zwalniane.push(o.geometry);
    grupa.add(o);
    return o;
  };
  const bryla = (s: GotowaSiatka, material: Material, porzadek = 1) => { if (s.indeksy.length > 0) dodaj(new Mesh(geometria(s), material), porzadek); };
  wymagane(wlasne.cien.uniforms['uPodloga'], 'położenie podłogi').value = 1e-3 - p.podloga;
  bryla(siatki.beton, m.beton);
  bryla(siatki.prety, m.prety);
  bryla(siatki.strzemiona, m.strzemiona);
  dodaj(new LineSegments(geometria(siatki.krawedzie), m.krawedzie), 3);
  dodaj(new Mesh(geometriaRys(model, bezPekniec(rysy, p, h), pola, ciecia(model, p)), m.rysy), 4);
  bryla(siatki.pekniecie, wlasne.pekniecie, 5);
  const kawalki = p.odlamki.map((o, nr) => {
    const siatka = dodaj(new Mesh(geometria(wymagane(siatki.odlamki[nr], 'odłamek')), m.beton), 1);
    siatka.matrixAutoUpdate = false;
    const xs = o.obrys.map((q) => q[0]);
    const srodek = new Vector3(xs.reduce((s, x) => s + x, 0) / xs.length, o.obrys.reduce((s, q) => s + q[1], 0) / xs.length, (o.odZ + o.doZ) / 2);
    const cien = o.okruch ? null : dodaj(new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), wlasne.cien), 0);
    if (cien) cien.matrixAutoUpdate = false;
    return { o, siatka, cien, gdzie: new Vector3(), doSrodka: new Matrix4().makeTranslation(-srodek.x, -srodek.y, -srodek.z), polowaX: (Math.max(...xs) - Math.min(...xs)) / 2, polowaZ: (o.doZ - o.odZ) / 2 };
  });

  // Wygięcie części z chwili tuż przed pęknięciem. Potem tylko maleje, bo belka odpręża się sprężyście.
  const dane = daneTekstury(ksztalt);
  const odstep = L / (PROBKI_CZESCI - 1);
  ksztaltyCzesci(model, p, pola).forEach((ksztaltCzesci, i) => {
    const { odX, doX } = wymagane(p.czesci[i], 'część belki');
    const w = (x: number) => wMiejscu(ksztaltCzesci, (q) => q.wygiecie, x);
    const krok = Math.min(odstep, (doX - odX) / 2);
    // Za swoim końcem część biegnie dalej prosto. Gdyby brała ugięcie sąsiedniej, na krawędzi zgniotu powstałaby szpara.
    const ugiecie = (x: number): number => (x < odX ? w(odX) + ((w(odX + krok) - w(odX)) / krok) * (x - odX)
      : x > doX ? w(doX) + ((w(doX) - w(doX - krok)) / krok) * (x - doX) : w(x));
    for (let k = 0; k < PROBKI_CZESCI; k++) {
      const x = odstep * k;
      dane.set([ugiecie(x) / 1000, (ugiecie(x + odstep) - ugiecie(x - odstep)) / (2000 * odstep), wMiejscu(pola, (q) => q.katSkrecenia, x) / 1000, 0], (i * PROBKI_CZESCI + k) * 4);
    }
  });
  ksztalt.needsUpdate = true;

  const granice = p.czesci.map((q) => (q.lewe === null ? q.odX : srodekPekniecia(wymagane(p.pekniecia[q.lewe], 'pęknięcie'), h, szerokoscSrodnikow(model), h, 0)));
  u.uGranice.value.fill(BEZ_CIECIA);
  u.uGranice.value.set(granice.slice(0, NAJWIECEJ_CZESCI));
  p.czesci.forEach((q, i) => wymagane(u.uSrodek.value[i], 'wartość dla shadera').set(q.srodek.x, q.srodek.y, 1, 0));
  u.uZiarno.value = model.projekt.materialy.kruszywo / 1000;
  const polowaB = Math.max(-model.geometria.szerokoscCalkowita.od, model.geometria.szerokoscCalkowita.do) / 1000;

  // Podpora stoi tam, gdzie zastało ją pęknięcie, a sprężysta i łyżwa ruszają się dalej.
  const podpory = model.projekt.belka.podpory.map(({ id, x }) => {
    const ruch = p.podpory.find((q) => q.id === id)?.opadla;
    const stoi = wMiejscu(pola, (q) => q.ugiecie, x) / 1000;
    return { x, opadla: (a: number, k: number) => (ruch ? element(ruch, a) + ((ruch[a + 1] ?? element(ruch, a)) - element(ruch, a)) * k : stoi) };
  });
  u.uPodpory.value.forEach((v, i) => v.set(podpory[i]?.x ?? BEZ_CIECIA, 0));

  const czescPod = (x: number): number => Math.max(granice.findLastIndex((g) => x >= g), 0);
  const punkt = (z: Vector3, wynik = new Vector3()): Vector3 => {
    const i = czescPod(z.x);
    const [{ x: dx, y: dy, z: obrot, w: skret }, { x: cx, y: cy, z: zostalo }] = [wymagane(u.uPoza.value[i], 'wartość dla shadera'), wymagane(u.uSrodek.value[i], 'wartość dla shadera')];
    const k = (i * PROBKI_CZESCI + Math.round((Math.min(Math.max(z.x, 0), L) / L) * (PROBKI_CZESCI - 1))) * 4;
    const a = element(dane, k + 2) * zostalo + skret;
    const [ry, rz] = [(z.y - yc) * Math.cos(a) - z.z * Math.sin(a), (z.y - yc) * Math.sin(a) + z.z * Math.cos(a)];
    const [x, y] = [z.x + element(dane, k + 1) * zostalo * ry - cx, yc + ry - element(dane, k) * zostalo - cy];
    return wynik.set(cx + dx + Math.cos(obrot) * x - Math.sin(obrot) * y, cy + dy + Math.sin(obrot) * x + Math.cos(obrot) * y, rz);
  };
  /** Ciężar zsuwa się z części pochylonej albo skręconej o więcej niż 0,5 rad. */
  const ciezarLezy = (i: number): number => {
    const { z, w } = wymagane(u.uPoza.value[i], 'wartość dla shadera');
    return Math.min(Math.max((0.55 - Math.max(Math.abs(z), Math.abs(w))) / 0.05, 0), 1);
  };
  /** Kawałek krótszy niż wysokość belki, który został przy ścianie. Ciężar leżał głównie obok, więc zsuwa się także z niego, zamiast wisieć w powietrzu. */
  const kikut = p.czesci.map((q) => q.nieruchoma && q.doX - q.odX < h);
  const [os, obrot, skala] = [new Vector3(), new Quaternion(), new Vector3(1, 1, 1)];
  const naroza = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

  function rzucCien(): void {
    let ile = 0;
    const cien = (od: number, do_: number, polowa: number, nadPodloga: number) => {
      if (ile >= NAJWIECEJ_BRYL_CIENIA) return;
      wymagane(u.uBryly.value[ile], 'bryła cienia').set(od, do_, polowa, Math.max(nadPodloga, 0));
      ile++;
    };
    p.czesci.forEach((q) => {
      // Tuż przed końcem, bo sam koniec należy już do sąsiedniej części.
      const [a, b] = [q.odX + 1e-3, q.doX - 1e-3];

      ([[a, 0], [b, 0], [a, h], [b, h]] as const).forEach(([x, y], i) => punkt(wymagane(naroza[i], 'naroże').set(x, y, 0), naroza[i]));
      const [xs, ys] = [naroza.map((v) => v.x), naroza.map((v) => v.y)];
      cien(Math.min(...xs), Math.max(...xs), polowaB, (Math.min(...ys) + (element(ys, 0) + element(ys, 1)) / 2) / 2 + p.podloga);
    });
    u.uIleBryl.value = ile;
    for (const { siatka, cien: plama, gdzie, polowaX, polowaZ } of kawalki) {
      if (!plama) continue;
      const wysoko = Math.max(gdzie.y + p.podloga - polowaZ, 0);
      // Pod kawałkiem, który leży na belce, jest już jej cień. Własny pojawia się, gdy kawałek wysuwa się poza jej obrys albo dolatuje do podłogi.
      const pozaBelka = (Math.abs(gdzie.z) + polowaZ - polowaB) / (2 * polowaZ);
      // Z wysoka mały kawałek nie rzuca widocznego cienia.
      const sila = Math.min(Math.max(pozaBelka, 1 - wysoko / 0.3, 0), 1) * Math.max(1 - wysoko / 0.8, 0);
      plama.visible = siatka.material === m.luzny && sila > 0;
      if (!plama.visible) continue;
      const rozmycie = 0.03 + 0.75 * wysoko;
      const [bokX, bokZ] = [polowaX + 2 * rozmycie, polowaZ + 2 * rozmycie];
      plama.matrix.set(bokX, rozmycie, 0, gdzie.x, 0, polowaX, 0, sila, 0, polowaZ, bokZ, gdzie.z, 0, 0, 0, 1);
      plama.matrixWorldNeedsUpdate = true;
    }
  }

  return {
    grupa, punkt,
    ustaw(t) {
      u.uCzas.value = t;
      const k = Math.min(Math.max(t / p.dt, 0), p.klatki - 1);
      const a = Math.min(Math.floor(k), Math.max(p.klatki - 2, 0));
      podpory.forEach((q, i) => { wymagane(u.uPodpory.value[i], 'wartość dla shadera').y = q.opadla(a, k - a); });
      p.czesci.forEach((q, i) => {
        const w = (n: number) => element(q.ruch, 4 * a + n) + ((q.ruch[4 * (a + 1) + n] ?? element(q.ruch, 4 * a + n)) - element(q.ruch, 4 * a + n)) * (k - a);
        wymagane(u.uPoza.value[i], 'wartość dla shadera').set(w(0), w(1), w(2), w(3));
        wymagane(u.uSrodek.value[i], 'wartość dla shadera').z = element(q.wygiecie, a) + ((q.wygiecie[a + 1] ?? element(q.wygiecie, a)) - element(q.wygiecie, a)) * (k - a);
      });
      const lezy = p.czesci.map((_, i) => ciezarLezy(i));
      p.czesci.forEach((_, i) => { wymagane(u.uSrodek.value[i], 'wartość dla shadera').w = Math.min(element(lezy, i), ...(kikut[i] ? [lezy[i - 1] ?? 1, lezy[i + 1] ?? 1] : [])); });
      for (const { o, siatka, gdzie, doSrodka } of kawalki) {
        const q = polozenieOdlamka(o, t);
        siatka.material = q ? m.luzny : m.beton;
        siatka.visible = !o.okruch || q !== null;
        if (!q) continue;
        siatka.matrix.compose(gdzie.set(...q.p), obrot.setFromAxisAngle(os.set(...q.os), q.kat), skala).multiply(doSrodka);
        siatka.matrixWorldNeedsUpdate = true;
      }
      rzucCien();
    },
    trzymaSie: (x) => wymagane(u.uSrodek.value[czescPod(x)], 'wartość dla shadera').w > 0.5,
    traf(promien) {
      // Części są prawie proste, więc wystarczy przecięcie promienia z pudłem każdej z nich w jej własnym układzie.
      let najblizej = Infinity;
      let miejsce: number | null = null;
      p.czesci.forEach((q, i) => {
        const [{ x: dx, y: dy, z: obrotCzesci }, { x: cx, y: cy }] = [wymagane(u.uPoza.value[i], 'wartość dla shadera'), wymagane(u.uSrodek.value[i], 'wartość dla shadera')];
        const [cos, sin] = [Math.cos(obrotCzesci), Math.sin(obrotCzesci)];
        const { origin: o, direction: d } = promien;
        const [ox, oy] = [o.x - cx - dx, o.y - cy - dy];
        const start = [cx + cos * ox + sin * oy, cy - sin * ox + cos * oy, o.z];
        const kier = [cos * d.x + sin * d.y, -sin * d.x + cos * d.y, d.z];
        const [min, max] = [[q.odX, 0, -polowaB], [q.doX, h, polowaB]];
        let [wejscie, wyjscie] = [0, Infinity];
        for (let n = 0; n < 3; n++) {
          const [t1, t2] = [(element(min, n) - element(start, n)) / element(kier, n), (element(max, n) - element(start, n)) / element(kier, n)];
          wejscie = Math.max(wejscie, Math.min(t1, t2));
          wyjscie = Math.min(wyjscie, Math.max(t1, t2));
        }
        if (wejscie > wyjscie || wejscie >= najblizej) return;
        najblizej = wejscie;
        miejsce = Math.min(Math.max(element(start, 0) + element(kier, 0) * wejscie, 0), L);
      });
      return miejsce;
    },
    zwolnij() {
      for (const g of zwalniane) g.dispose();
      grupa.clear();
    },
  };
}

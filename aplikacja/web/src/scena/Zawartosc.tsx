/** Obiekty trójwymiarowe. Geometria zależy od belki i zbrojenia, a obciążenie zmienia tylko uniformy i tablicę pól. */
import { zapamietajRysunek } from './plotna.ts';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, type Group, InstancedBufferAttribute, InstancedMesh, LineSegments, type Material, Matrix4, Mesh, PlaneGeometry, Scene, ShaderMaterial, type Vector3 } from 'three';
import { oparcieWModelu, trzyma, type AnalizaPozarowa, type Model, type StanPrzekroju } from '@strzemie/silnik';
import type { Pokaz } from '../stan/pokaz.ts';
import type { IdMapy } from '../stan/widok.ts';
import { naHex } from '../ui/kolor.ts';
import {
  geometriaBetonu, geometriaKlina, geometriaKola, geometriaKrawedzi, geometriaLuku, geometriaObwodki, geometriaPasow, geometriaPreta,
  geometriaPrzekroju, geometriaPudla, geometriaRamki, geometriaSpirali, geometriaSprezyny, geometriaStozka, geometriaStrzemienia, geometriaWalca, geometriaWykresu,
} from './geometrie.ts';
import type { Zaslonieta } from './kadr.ts';
import { Kamera } from './Kamera.tsx';
import { skrajneOdksztalcenia } from './pola.ts';
import { NAPREZENIA, skalaPrzekroju } from './mapy.ts';
import type { Wytrzymalosci } from '../stan/wytrzymalosci.ts';
import type { Most } from './most.ts';
import type { Egzemplarz, Element } from './bryly.ts';
import type { RosnaceObciazenie, Wyposazenie } from './obciazenia.ts';
import { pozaPrzerwami, PROMIEN_SPREZYNY, przerwyBelki, type Przerwa } from './podpory.ts';
import { materialyRozpadu, type MaterialyRozpadu } from './rozpad.ts';
import { Ruch } from './Ruch.tsx';
import { wstegiRys, type Rysa } from './rysy.ts';
import { BEZ_CIECIA, naOklab, PROBKI_PRZEKROJU, type Zasoby } from './shadery.ts';
import { Temperatura } from './Temperatura.tsx';
import type { Strzemiona } from './wskazanie.ts';
import { obrotWUniformie, scianyBoczne } from './wykres.ts';
import { POZA_STREFAMI } from './zbrojenie.ts';

export interface PropsZawartosci {
  most: Most;
  zasoby: Zasoby;
  model: Model;
  dane: Float32Array<ArrayBuffer>;
  strzemiona: readonly Strzemiona[];
  wyposazenie: Wyposazenie;
  /** Obciążenia rosnące w próbie, w bieżącej chwili. null = stoją takie jak w projekcie. */
  rosnaceObciazenie: RosnaceObciazenie | null;
  mapa: IdMapy;
  /** Pożar do mapy temperatury. */
  ogien: AnalizaPozarowa | null;
  skala: number;
  skalaSkretu: number;
  rysy: readonly Rysa[];
  /** Nieprzezroczysty beton zamiast szkła, bez kolorów mapy. */
  pelny: boolean;
  /** Pękająca belka. null = belka jest cała. */
  pokaz: Pokaz | null;
  /** Odległość od spodu belki do podłogi, m. */
  podloga: number;
  x: number;
  przeciety: boolean;
  przekroj: StanPrzekroju | null;
  wytrzymalosci: Wytrzymalosci;
  zaslonieta: Zaslonieta;
  /** Obrys miejsca, w którym można obejrzeć przekrój. */
  zRamka: boolean;
  /** Wykres siły na bryle: w ilu płaszczyznach. Wysokość jest w tablicy pól. */
  wykres: 'pion' | 'obie' | null;
  /** Czy belka zgina się też w bok. */
  dwaKierunki: boolean;
  /** Belka nie stoi, więc kołysze się tak, jak pozwalają podpory, a w miejscu zostaje jej ślad. */
  mechanizm: boolean;
}

/** Od takiego cosinusa kąta między osią belki a kierunkiem patrzenia widać już właściwie samo jej czoło. */
export const WZDLUZ_BELKI = 0.97;

interface Zwalniane {
  dispose: () => void;
}

/** Zasób karty graficznej, który znika razem ze zmianą zależności. */
function useZwalniane<T extends Zwalniane>(utworz: () => T, zaleznosci: readonly unknown[]): T {
  const zasob = useMemo(utworz, zaleznosci);
  useEffect(() => () => zasob.dispose(), [zasob]);
  return zasob;
}

interface DaneEgzemplarzy {
  macierze: readonly Matrix4[];
  /** Atrybuty: nazwa, liczba składowych, wartości wszystkich egzemplarzy po kolei. */
  atrybuty: readonly (readonly [string, number, readonly number[]])[];
}

/** Jedna geometria powielona wiele razy. Bufory mają zapas, więc przeciąganie obciążenia ich nie wymienia. */
function usePowielone(utworz: () => BufferGeometry, zaleznosci: readonly unknown[], material: Material, d: DaneEgzemplarzy, porzadek = 0): InstancedMesh {
  const ile = d.macierze.length;
  const pojemnosc = 2 ** Math.ceil(Math.log2(Math.max(ile, 4)));
  const geometria = useZwalniane(() => {
    const g = utworz();
    for (const [nazwa, skladowe] of d.atrybuty) {
      g.setAttribute(nazwa, new InstancedBufferAttribute(new Float32Array(pojemnosc * skladowe), skladowe));
    }
    return g;
  }, [pojemnosc, ...zaleznosci]);
  const siatka = useZwalniane(() => {
    const m = new InstancedMesh(geometria, material, pojemnosc);
    m.frustumCulled = false;
    m.renderOrder = porzadek;
    return m;
  }, [geometria, material]);
  useLayoutEffect(() => {
    siatka.count = ile;
    d.macierze.forEach((m, i) => siatka.setMatrixAt(i, m));
    siatka.instanceMatrix.needsUpdate = true;
    for (const [nazwa, , wartosci] of d.atrybuty) {
      const a = geometria.getAttribute(nazwa) as InstancedBufferAttribute;
      a.array.set(wartosci);
      a.needsUpdate = true;
    }
  }, [siatka, geometria, d, ile]);
  return siatka;
}

export const Zawartosc = memo(function Zawartosc(p: PropsZawartosci) {
  const { most, zasoby, model, x } = p;
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    most.odswiez = () => invalidate();
  }, [most, invalidate]);
  useUniformy(p);
  const { gl, scene, camera } = useThree();
  useEffect(() => zapamietajRysunek(gl.domElement, () => gl.render(scene, camera)), [gl, scene, camera]);
  // Materiały przekroju są na początku niewidoczne. Bez tego pierwsze przecięcie czekałoby na ich kompilację.
  useEffect(() => void gl.compileAsync(scene, camera), [gl, scene, camera]);
  useBlizniaki(zasoby);
  // Każda zmiana danych to dokładnie jedna nowa klatka.
  useLayoutEffect(() => invalidate());
  const cala = useRef<Group>(null);
  const zbrojenie = useRef<Group>(null);
  const wlasne = useMemo(() => materialyRozpadu(zasoby), [zasoby]);
  useEffect(() => () => { wlasne.pekniecie.dispose(); wlasne.cien.dispose(); }, [wlasne]);
  return (
    <>
      <Kamera most={most} model={model} x={x} przeciety={p.przeciety} zaslonieta={p.zaslonieta} podloga={p.podloga} dwaKierunki={p.dwaKierunki} />
      <Ruch
        most={most} zasoby={zasoby} materialyRozpadu={wlasne} model={model} dane={p.dane} skala={p.skala} skalaSkretu={p.skalaSkretu} pelny={p.pelny}
        pokaz={p.pokaz} mechanizm={p.mechanizm} rysy={p.rysy} podloga={p.podloga} cala={cala} zbrojenie={zbrojenie}
      />
      <group ref={cala}>
        <Beton model={model} zasoby={zasoby} slad={p.mechanizm} />
        <RysyBelki model={model} zasoby={zasoby} rysy={p.rysy} />
        <group ref={zbrojenie}>
          <Prety model={model} zasoby={zasoby} przeciety={p.przeciety} />
          {p.strzemiona.map((s) => <StrzemionaTypu key={`${s.srednica}/${s.ramiona}`} s={s} zasoby={zasoby} model={model} />)}
        </group>
      </group>
      <Przygotowane zasoby={zasoby} wlasne={wlasne} />
      {p.ogien ? <Temperatura model={model} pozar={p.ogien} zasoby={zasoby} /> : null}
      <Przekroj model={model} zasoby={zasoby} przeciety={p.przeciety} zRamka={p.zRamka} />
      <WyposazenieBelki w={p.wyposazenie} rosnace={p.rosnaceObciazenie} zasoby={zasoby} />
      {p.wykres ? <WykresNaBelce model={model} zasoby={zasoby} most={most} wBok={p.wykres === 'obie'} /> : null}
      {/* Z bliska rozmyty cień zajmowałby pół obrazu i urywał się na jego brzegu. */}
      {p.przeciety ? null : <Cien model={model} zasoby={zasoby} podloga={p.podloga} />}
    </>
  );
});

/**
 * Pierwsze obciążenie w bok przełącza wszystkie materiały na drugi wariant. Bez przygotowania obraz stanąłby wtedy na czas ich
 * kompilacji, akurat w trakcie obracania strzałki. Czekamy, aż przeglądarka nie ma nic do roboty, więc start się nie wydłuża.
 */
function useBlizniaki(zasoby: Zasoby): void {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    const obok = new Scene();
    const przygotuj = () => {
      scene.traverse((o) => {
        if (!(o instanceof Mesh || o instanceof LineSegments) || !(o.material instanceof ShaderMaterial)) return;
        const m = zasoby.blizniak(o.material);
        if (m) obok.add(o instanceof InstancedMesh ? new InstancedMesh(o.geometry, m, 1) : o instanceof LineSegments ? new LineSegments(o.geometry, m) : new Mesh(o.geometry, m));
      });
      void gl.compileAsync(obok, camera);
    };
    const wolne = 'requestIdleCallback' in window ? { id: requestIdleCallback(przygotuj, { timeout: 4000 }), odwolaj: (id: number) => cancelIdleCallback(id) }
      : { id: setTimeout(przygotuj, 1500) as unknown as number, odwolaj: (id: number) => clearTimeout(id) };
    return () => {
      wolne.odwolaj(wolne.id);
      obok.traverse((o) => { if (o instanceof Mesh || o instanceof LineSegments) (o.material as ShaderMaterial).dispose(); });
    };
  }, [gl, scene, camera, zasoby]);
}

/** Materiały z tych samych tokenów co interfejs. Kolor niesie tylko mapa i to, co można chwycić. */
const KOLORY_SCENY = {
  uZle: 'var(--zle)', uBeton: 'color-mix(in oklab, var(--tekst) 15%, var(--tlo))', uRysa: 'var(--tekst)', uLinia: 'var(--tekst-2)',
  uStal: 'var(--tekst-2)', uStrzemie: 'color-mix(in oklab, var(--tekst) 50%, var(--tlo))', uCokol: 'color-mix(in oklab, var(--tekst) 15%, var(--tlo))',
  uChwyt: 'var(--chwyt)', uChwytMocny: 'color-mix(in oklab, var(--chwyt) 50%, var(--tekst))', uCien: 'var(--tekst)', uTlo: 'var(--tlo)', uWykres: 'var(--dane-3)',
} as const;

function useUniformy({ zasoby, model, mapa, x, przeciety, przekroj, wytrzymalosci }: PropsZawartosci) {
  const { uniformy: u, rozklad } = zasoby;
  const { width, height } = useThree((s) => s.size);

  useLayoutEffect(() => {
    for (const [uniform, kolor] of Object.entries(KOLORY_SCENY)) {
      u[uniform as keyof typeof KOLORY_SCENY].value.set(naHex(kolor));
    }
    NAPREZENIA.forEach((k, i) => naOklab(naHex(k), u.uNaprezenia.value[i]));
    skalaPrzekroju(mapa, model)?.kolory.forEach((k, i) => naOklab(naHex(k), u.uMapa.value[i]));
  }, [u, mapa, model]);

  useLayoutEffect(() => {
    const { geometria, projekt } = model;
    u.uL.value = projekt.belka.dlugosc;
    u.uH.value = geometria.h / 1000;
    u.uYc.value = geometria.yc / 1000;
    u.uFc.value = wytrzymalosci.fc;
    u.uFct.value = wytrzymalosci.fct;
    u.uFy.value = wytrzymalosci.fy;
    u.uFyw.value = wytrzymalosci.fyw;
    // Odkształcenia są w promilach.
    u.uEs.value = model.stal.Es / 1000;
    zasoby.ustawPrzestrzen(model.przestrzen !== null);
    u.uObrot.value.set(...obrotWUniformie(model));
    u.uSciany.value.copy(scianyBoczne(geometria));
    u.uZebra.value = model.stal.zebrowana ? 1 : 0;
    u.uZebraStrzemion.value = model.stalStrzemion.zebrowana ? 1 : 0;
  }, [u, model, wytrzymalosci]);

  useLayoutEffect(() => {
    u.uX.value = x;
    u.uCiecie.value = przeciety ? x : BEZ_CIECIA;
    u.uTryb.value = { brak: 0, wytezenie: 1, ugiecie: 1, rysy: 1, betonNaprezenia: 2, stalNaprezenia: 3, temperatura: 4 }[mapa];
    // Rysy są policzone bez pożaru, więc na obrazie pożaru ich nie ma.
    u.uSilaRys.value = mapa === 'rysy' ? 1 : mapa === 'temperatura' ? 0 : 0.75;
    u.uEkran.value.set(width, height);
  }, [u, x, przeciety, mapa, width, height]);

  useLayoutEffect(() => {
    const t = rozklad.image.data as Float32Array;
    const beton = przekroj?.beton ?? [];
    const h = model.geometria.h;
    u.uSkrajne.value.set(0, 0);
    if (przekroj?.naroza && ukosnyRozklad(przekroj, model, t, u)) {
      rozklad.needsUpdate = true;
      return;
    }
    for (let i = 0, k = 0; i < PROBKI_PRZEKROJU; i++) {
      const y = (h * i) / (PROBKI_PRZEKROJU - 1);
      while (k < beton.length - 2 && beton[k + 1]!.y < y) k++;
      const [a, b] = [beton[k], beton[k + 1]];
      t[i] = a && b ? a.sigma + (b.sigma - a.sigma) * Math.min(Math.max((y - a.y) / Math.max(b.y - a.y, 1e-6), 0), 1) : 0;
    }
    rozklad.needsUpdate = true;
    u.uYOsi.value = przekroj?.yOsi == null ? -1 : przekroj.yOsi / 1000;
  }, [u, rozklad, przekroj, model]);
}

/**
 * Naprężenie na powierzchni cięcia, gdy oś obojętna jest pochylona. Zależy już nie od wysokości, tylko od odkształcenia w danym miejscu,
 * więc tablica idzie po odkształceniach, a shader liczy je z płaszczyzny. Fałsz = oś jest pozioma i wystarcza zwykły rozkład.
 */
function ukosnyRozklad({ naroza = [], beton }: StanPrzekroju, { geometria }: Model, t: Float32Array, u: Zasoby['uniformy']): boolean {
  const punkty = [...naroza, ...beton.map((p) => ({ ...p, z: 0 }))];
  // Płaszczyzna przez trzy naroża, które nie leżą na jednej prostej.
  const [a] = naroza;
  const b = a && naroza.find((p) => Math.abs(p.y - a.y) > 1);
  const c = a && b && naroza.find((p) => Math.abs((b.y - a.y) * (p.z - a.z) - (b.z - a.z) * (p.y - a.y)) > 1);
  if (!a || !b || !c) return false;
  const det = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
  const ky = ((b.epsilon - a.epsilon) * (c.z - a.z) - (c.epsilon - a.epsilon) * (b.z - a.z)) / det;
  const kz = ((c.epsilon - a.epsilon) * (b.y - a.y) - (b.epsilon - a.epsilon) * (c.y - a.y)) / det;
  const e0 = a.epsilon - ky * a.y - kz * a.z;
  const [max, min] = skrajneOdksztalcenia(geometria, e0, ky, kz);
  if (!(max > min)) return false;
  punkty.sort((p, q) => p.epsilon - q.epsilon);
  for (let i = 0, k = 0; i < PROBKI_PRZEKROJU; i++) {
    const e = min + ((max - min) * i) / (PROBKI_PRZEKROJU - 1);
    while (k < punkty.length - 2 && punkty[k + 1]!.epsilon < e) k++;
    const [p, q] = [punkty[k]!, punkty[k + 1]!];
    t[i] = p.sigma + (q.sigma - p.sigma) * Math.min(Math.max((e - p.epsilon) / Math.max(q.epsilon - p.epsilon, 1e-9), 0), 1);
  }
  u.uPlaszczyzna.value.set(e0, ky * 1000, kz * 1000);
  u.uSkrajne.value.set(min, max);
  return true;
}

/** Wykres nie zależy od obciążenia, tylko od długości belki. Wysokość bierze shader z tablicy pól. */
const WykresNaBelce = memo(function WykresNaBelce({ model, zasoby, most, wBok }: { model: Model; zasoby: Zasoby; most: Most; wBok: boolean }) {
  const L = model.projekt.belka.dlugosc;
  const grupa = useRef<Group>(null);
  const siatki = useMemo(() => geometriaWykresu(L, wBok), [L, wBok]);
  useEffect(() => () => { siatki.wypelnienie.dispose(); siatki.linie.dispose(); }, [siatki]);
  useLayoutEffect(() => {
    // Patrząc wzdłuż belki, wykres jest ustawiony krawędzią i tylko zasłania przekrój.
    const schowaj = () => { if (grupa.current && most.kamera) grupa.current.visible = Math.abs(most.kamera.matrixWorld.elements[8]!) < WZDLUZ_BELKI; };
    most.nakladki.add(schowaj);
    return () => void most.nakladki.delete(schowaj);
  }, [most]);
  return (
    <group ref={grupa}>
      <mesh geometry={siatki.wypelnienie} material={zasoby.materialy.wykres} frustumCulled={false} renderOrder={5} dispose={null} />
      <mesh geometry={siatki.linie} material={zasoby.materialy.wykres} frustumCulled={false} renderOrder={6} dispose={null} />
    </group>
  );
});

/** Szczeliny w przegubach. Zależą tylko od belki i przekroju, więc przeciąganie siły ich nie liczy. */
const usePrzerwy = (model: Model): Przerwa[] => useMemo(() => przerwyBelki(model), [model.projekt.belka.przeguby, model.projekt.belka.dlugosc, model.projekt.przekroj]);

const Beton = memo(function Beton({ model, zasoby, slad }: { model: Model; zasoby: Zasoby; slad: boolean }) {
  const { przekroj, belka } = model.projekt;
  const { geometria } = model;
  const przerwy = usePrzerwy(model);
  const czesci = useMemo(() => pozaPrzerwami(0, belka.dlugosc, przerwy), [belka.dlugosc, przerwy]);
  const bryla = useZwalniane(() => geometriaBetonu(geometria, belka.dlugosc, czesci), [przekroj, czesci]);
  const krawedzie = useZwalniane(() => geometriaKrawedzi(geometria, belka.dlugosc, czesci), [przekroj, czesci]);
  return (
    <>
      <mesh geometry={bryla} material={zasoby.materialy.betonTyl} frustumCulled={false} renderOrder={1} dispose={null} />
      <mesh geometry={bryla} material={zasoby.materialy.betonPrzod} frustumCulled={false} renderOrder={2} dispose={null} />
      <lineSegments geometry={krawedzie} material={zasoby.materialy.krawedzie} frustumCulled={false} renderOrder={3} dispose={null} />
      <lineSegments geometry={krawedzie} material={zasoby.materialy.slad} visible={slad} frustumCulled={false} renderOrder={3} dispose={null} />
    </>
  );
});

const RysyBelki = memo(function RysyBelki({ model, zasoby, rysy }: { model: Model; zasoby: Zasoby; rysy: readonly Rysa[] }) {
  const { przekroj, zbrojenie } = model.projekt;
  const przerwy = usePrzerwy(model);
  const geometria = useZwalniane(() => {
    const w = wstegiRys(model, rysy.filter((r) => pozaSzczelina(r.x, przerwy)));
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(w.position, 3));
    g.setAttribute('normal', new BufferAttribute(w.normal, 3));
    g.setAttribute('aKier', new BufferAttribute(w.aKier, 3));
    g.setAttribute('aRysa', new BufferAttribute(w.aRysa, 4));
    g.setIndex(new BufferAttribute(w.indeksy, 1));
    return g;
  }, [rysy, przekroj, zbrojenie, przerwy]);
  return <mesh geometry={geometria} material={zasoby.materialy.rysy} frustumCulled={false} renderOrder={4} dispose={null} />;
});

/** Materiały pękniętej belki czekają gotowe. Bez tego pierwsze pęknięcie zatrzymałoby obraz na czas ich kompilacji. */
const Przygotowane = memo(function Przygotowane({ zasoby, wlasne }: { zasoby: Zasoby; wlasne: MaterialyRozpadu }) {
  const pusta = useZwalniane(() => new BufferGeometry(), []);
  return (
    <group visible={false}>
      {[...Object.values(zasoby.rozpad), wlasne.pekniecie, wlasne.cien].map((m) => <mesh key={m.uuid} geometry={pusta} material={m} dispose={null} />)}
    </group>
  );
});

const pozaSzczelina = (x: number, przerwy: readonly Przerwa[]): boolean => przerwy.every((p) => x <= p.od || x >= p.do);

function danePretow(model: Model, przerwy: readonly Przerwa[]): DaneEgzemplarzy {
  const macierze: Matrix4[] = [];
  const pret: number[] = [];
  let numer = 0;
  model.prety.forEach((grupa, g) => {
    const { odX, doX } = model.projekt.zbrojenie.prety[g]!;
    // Belka jest w przegubie przecięta, więc pręt też. Oba kawałki mają ten sam numer i zaznaczają się razem.
    const kawalki = pozaPrzerwami(odX, doX, przerwy);
    for (const { y, z, srednica } of grupa) {
      const r = srednica / 2000;
      for (const [od, doo] of kawalki) {
        pret.push(g, numer, od, doo);
        macierze.push(new Matrix4().makeScale(doo - od, r, r).setPosition(od, y / 1000, z / 1000));
      }
      numer++;
    }
  });
  return { macierze, atrybuty: [['aPret', 4, pret]] };
}

const Prety = memo(function Prety({ model, zasoby, przeciety }: { model: Model; zasoby: Zasoby; przeciety: boolean }) {
  const { prety, obrysPretow, kola } = zasoby.materialy;
  const { zbrojenie, przekroj } = model.projekt;
  const przerwy = usePrzerwy(model);
  const dane = useMemo(() => danePretow(model, przerwy), [zbrojenie, przekroj, model.projekt.materialy.kruszywo, przerwy]);
  const siatka = usePowielone(geometriaPreta, [], prety, dane);
  const obrys = usePowielone(geometriaPreta, [], obrysPretow, dane, 4);
  const naCieciu = usePowielone(geometriaKola, [], kola, dane);
  return (
    <>
      <primitive object={siatka} />
      <primitive object={obrys} />
      <primitive object={naCieciu} visible={przeciety} />
    </>
  );
});

const StrzemionaTypu = memo(function StrzemionaTypu({ s, zasoby, model }: { s: Strzemiona; zasoby: Zasoby; model: Model }) {
  const przerwy = usePrzerwy(model);
  const material = useZwalniane(() => zasoby.materialStrzemion(s.srednica, s.strefa[0] === POZA_STREFAMI), [zasoby, s.srednica, s.strefa[0] === POZA_STREFAMI]);
  const dane = useMemo<DaneEgzemplarzy>(() => {
    const widoczne = s.x.flatMap((x, i) => (pozaSzczelina(x, przerwy) ? [i] : []));
    return {
      macierze: widoczne.map((i) => new Matrix4().makeTranslation(s.x[i]!, 0, 0)),
      atrybuty: [['aNumer', 1, widoczne.map((i) => s.odNumeru + i)], ['aStrefa', 1, widoczne.map((i) => s.strefa[i]!)]],
    };
  }, [s, przerwy]);
  const geometria = () => geometriaStrzemienia(s.osie, s.srednica);
  const siatka = usePowielone(geometria, [s], material, dane);
  const obrys = usePowielone(geometria, [s], zasoby.materialy.obrysStrzemion, dane, 4);
  return (
    <>
      <primitive object={siatka} />
      <primitive object={obrys} />
    </>
  );
});

const Przekroj = memo(function Przekroj({ model, zasoby, przeciety, zRamka }: { model: Model; zasoby: Zasoby; przeciety: boolean; zRamka: boolean }) {
  const { geometria } = model;
  const zaleznosci = [model.projekt.przekroj];
  const wypelnienie = useZwalniane(() => geometriaPrzekroju(geometria), zaleznosci);
  const obwodka = useZwalniane(() => geometriaObwodki(geometria), zaleznosci);
  const ramka = useZwalniane(() => geometriaRamki(geometria), zaleznosci);
  const m = zasoby.materialy;
  return (
    <>
      <mesh geometry={wypelnienie} material={m.przekroj} visible={przeciety} frustumCulled={false} dispose={null} />
      <lineSegments geometry={obwodka} material={m.obwodka} visible={przeciety} frustumCulled={false} renderOrder={3} dispose={null} />
      <mesh geometry={ramka} material={m.ramka} visible={zRamka && !przeciety} frustumCulled={false} dispose={null} />
    </>
  );
});

/** Podpora osiada razem z belką w całości, chyba że sama mówi inaczej. */
const IDZIE_CALA = [-1e6, -1e6 + 64] as const;

/** Pojazd ma kilka osi, a zaznacza się go jako całość, więc każda oś dostaje numer pierwszej. */
const daneWyposazenia = (e: readonly Egzemplarz[], elementy: readonly Element[]): DaneEgzemplarzy => ({
  macierze: e.map((q) => q.macierz),
  atrybuty: [['aJazda', 3, e.flatMap((q) => [...(q.sciska ?? IDZIE_CALA), q.sztywno ? 1 : 0])], ['aCecha', 4, e.flatMap((q) => {
    const { rodzaj, id } = elementy[q.element]!.zaznaczenie;
    return [q.kx, q.ky, elementy.findIndex((v) => v.zaznaczenie.id === id && v.zaznaczenie.rodzaj === rodzaj), q.neutralny ? 1 : 0];
  })]],
});

const WyposazenieBelki = memo(function WyposazenieBelki({ w, rosnace, zasoby }: { w: Wyposazenie; rosnace: RosnaceObciazenie | null; zasoby: Zasoby }) {
  const { wyposazenie, pasy } = zasoby.materialy;
  const dane = useMemo(() => ({
    walce: daneWyposazenia(w.walce, w.elementy), stozki: daneWyposazenia(w.stozki, w.elementy),
    pudla: daneWyposazenia(w.pudla, w.elementy), luki: daneWyposazenia(w.luki, w.elementy),
    kliny: daneWyposazenia(w.kliny, w.elementy), sprezyny: daneWyposazenia(w.sprezyny, w.elementy), spirale: daneWyposazenia(w.spirale, w.elementy),
  }), [w]);
  const walce = usePowielone(geometriaWalca, [], wyposazenie, dane.walce);
  const stozki = usePowielone(geometriaStozka, [], wyposazenie, dane.stozki);
  const pudla = usePowielone(geometriaPudla, [], wyposazenie, dane.pudla);
  const luki = usePowielone(geometriaLuku, [], wyposazenie, dane.luki);
  const kliny = usePowielone(geometriaKlina, [], wyposazenie, dane.kliny);
  const sprezyny = usePowielone(() => geometriaSprezyny(PROMIEN_SPREZYNY), [], wyposazenie, dane.sprezyny);
  const spirale = usePowielone(geometriaSpirali, [], wyposazenie, dane.spirale);
  const sciany = useZwalniane(() => geometriaPasow(w.pasy), [w.pasy]);
  const narysowane = useRef<Wyposazenie | null>(null);
  useLayoutEffect(() => { narysowane.current = null; }, [w, rosnace]);
  // Po kroku pokazu, a przed narysowaniem klatki, więc strzałki mają dokładnie tę długość, którą pokazuje suwak.
  useFrame(() => {
    const nowe = rosnace?.teraz();
    if (!nowe || nowe === narysowane.current) return;
    narysowane.current = nowe;
    for (const [siatka, egzemplarze] of [[walce, nowe.walce], [stozki, nowe.stozki], [pudla, nowe.pudla], [luki, nowe.luki]] as const) {
      siatka.count = egzemplarze.length;
      egzemplarze.forEach((q, i) => siatka.setMatrixAt(i, q.macierz));
      siatka.instanceMatrix.needsUpdate = true;
    }
    const polozenia = sciany.getAttribute('position');
    polozenia.array.set(geometriaPasow(nowe.pasy).getAttribute('position').array);
    polozenia.needsUpdate = true;
  }, -1);
  return (
    <>
      <primitive object={walce} />
      <primitive object={stozki} />
      <primitive object={pudla} />
      <primitive object={luki} visible={w.luki.length > 0} />
      <primitive object={kliny} visible={w.kliny.length > 0} />
      <primitive object={sprezyny} visible={w.sprezyny.length > 0} />
      <primitive object={spirale} visible={w.spirale.length > 0} />
      <mesh geometry={sciany} material={pasy} visible={w.pasy.length > 0} frustumCulled={false} renderOrder={5} dispose={null} />
    </>
  );
});

const Cien = memo(function Cien({ model, zasoby, podloga: H }: { model: Model; zasoby: Zasoby; podloga: number }) {
  const L = model.projekt.belka.dlugosc;
  const h = model.geometria.h / 1000;
  const b = Math.max(...model.geometria.pasma.map((q) => q.b)) / 2000;
  const { podpory } = model.projekt.belka;
  const { uStopy, uIleStop } = zasoby.uniformy;
  useLayoutEffect(() => {
    uIleStop.value = podpory.length;
    podpory.forEach((p, i) => {
      const naKoncu = p.wiezy.obrot === 'zablokowany' && (p.x === 0 || p.x === L);
      const stopa: Vector3 = uStopy.value[i]!;
      // Teleskop i łyżwa mają luz między belką a ścianą.
      const luz = trzyma(p.wiezy.wzdluz) && trzyma(p.wiezy.pion) ? 0.05 : 0.24;
      if (naKoncu) stopa.set(p.x + (p.x === 0 ? -1 : 1) * (0.3 + luz) * h, 0.3 * h, b + 0.2 * h);
      else stopa.set(p.x, Math.max(oparcieWModelu(model, p).doOsiTeoretycznej_m, 0.16 * h), 0.55 * (model.geometria.pasma[0]!.b / 1000));
    });
  });
  const margines = 4 * H + h;
  const plaszczyzna = useZwalniane(() => new PlaneGeometry(), []);
  return (
    <mesh
      geometry={plaszczyzna} material={zasoby.materialy.cien} position={[L / 2, -H, 0]} rotation-x={-Math.PI / 2}
      scale={[L + 2 * margines, 2 * (b + margines), 1]} renderOrder={-1} dispose={null}
    />
  );
});

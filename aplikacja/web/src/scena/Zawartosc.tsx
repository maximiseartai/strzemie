/** Obiekty trójwymiarowe. Geometria zależy od belki i zbrojenia, a obciążenie zmienia tylko uniformy i tablicę pól. */
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, type Group, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, PlaneGeometry, type Vector3 } from 'three';
import type { AnalizaPozarowa, Model, StanPrzekroju } from '@strzemie/silnik';
import type { Pokaz } from '../stan/pokaz.ts';
import type { IdMapy } from '../stan/widok.ts';
import { naHex } from '../ui/kolor.ts';
import {
  geometriaBetonu, geometriaKola, geometriaKrawedzi, geometriaLuku, geometriaObwodki, geometriaPasow, geometriaPreta,
  geometriaPrzekroju, geometriaPudla, geometriaRamki, geometriaStozka, geometriaStrzemienia, geometriaWalca,
} from './geometrie.ts';
import type { Zaslonieta } from './kadr.ts';
import { Kamera } from './Kamera.tsx';
import { NAPREZENIA, skalaPrzekroju, type Wytrzymalosci } from './mapy.ts';
import type { Most } from './most.ts';
import type { Egzemplarz, Element, Wyposazenie } from './obciazenia.ts';
import { materialyRozpadu, type MaterialyRozpadu } from './rozpad.ts';
import { Ruch } from './Ruch.tsx';
import { wstegiRys, type Rysa } from './rysy.ts';
import { BEZ_CIECIA, naOklab, PROBKI_PRZEKROJU, type Zasoby } from './shadery.ts';
import { Temperatura } from './Temperatura.tsx';
import type { Strzemiona } from './wskazanie.ts';
import { POZA_STREFAMI } from './zbrojenie.ts';

export interface PropsZawartosci {
  most: Most;
  zasoby: Zasoby;
  model: Model;
  dane: Float32Array<ArrayBuffer>;
  strzemiona: readonly Strzemiona[];
  wyposazenie: Wyposazenie;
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
}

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
  // Materiały przekroju są na początku niewidoczne. Bez tego pierwsze przecięcie czekałoby na ich kompilację.
  useEffect(() => void gl.compileAsync(scene, camera), [gl, scene, camera]);
  // Każda zmiana danych to dokładnie jedna nowa klatka.
  useLayoutEffect(() => invalidate());
  const cala = useRef<Group>(null);
  const zbrojenie = useRef<Group>(null);
  const wlasne = useMemo(() => materialyRozpadu(zasoby), [zasoby]);
  useEffect(() => () => { wlasne.pekniecie.dispose(); wlasne.cien.dispose(); }, [wlasne]);
  return (
    <>
      <Kamera most={most} model={model} x={x} przeciety={p.przeciety} zaslonieta={p.zaslonieta} podloga={p.podloga} />
      <Ruch
        most={most} zasoby={zasoby} materialyRozpadu={wlasne} model={model} dane={p.dane} skala={p.skala} skalaSkretu={p.skalaSkretu} pelny={p.pelny}
        pokaz={p.pokaz} rysy={p.rysy} podloga={p.podloga} cala={cala} zbrojenie={zbrojenie}
      />
      <group ref={cala}>
        <Beton model={model} zasoby={zasoby} />
        <RysyBelki model={model} zasoby={zasoby} rysy={p.rysy} />
        <group ref={zbrojenie}>
          <Prety model={model} zasoby={zasoby} przeciety={p.przeciety} />
          {p.strzemiona.map((s) => <StrzemionaTypu key={`${s.srednica}/${s.ramiona}`} s={s} zasoby={zasoby} />)}
        </group>
      </group>
      <Przygotowane zasoby={zasoby} wlasne={wlasne} />
      {p.ogien ? <Temperatura model={model} pozar={p.ogien} zasoby={zasoby} /> : null}
      <Przekroj model={model} zasoby={zasoby} przeciety={p.przeciety} zRamka={p.zRamka} />
      <WyposazenieBelki w={p.wyposazenie} zasoby={zasoby} />
      {/* Z bliska rozmyty cień zajmowałby pół obrazu i urywał się na jego brzegu. */}
      {p.przeciety ? null : <Cien model={model} zasoby={zasoby} podloga={p.podloga} />}
    </>
  );
});

/** Materiały z tych samych tokenów co interfejs. Kolor niesie tylko mapa i to, co można chwycić. */
const KOLORY_SCENY = {
  uZle: 'var(--zle)', uBeton: 'color-mix(in oklab, var(--tekst) 15%, var(--tlo))', uRysa: 'var(--tekst)', uLinia: 'var(--tekst-2)',
  uStal: 'var(--tekst-2)', uStrzemie: 'color-mix(in oklab, var(--tekst) 50%, var(--tlo))', uCokol: 'color-mix(in oklab, var(--tekst) 15%, var(--tlo))',
  uChwyt: 'var(--chwyt)', uChwytMocny: 'color-mix(in oklab, var(--chwyt) 50%, var(--tekst))', uCien: 'var(--tekst)',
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

const Beton = memo(function Beton({ model, zasoby }: { model: Model; zasoby: Zasoby }) {
  const { przekroj, belka } = model.projekt;
  const { geometria } = model;
  const bryla = useZwalniane(() => geometriaBetonu(geometria, belka.dlugosc), [przekroj, belka.dlugosc]);
  const krawedzie = useZwalniane(() => geometriaKrawedzi(geometria, belka.dlugosc), [przekroj, belka.dlugosc]);
  return (
    <>
      <mesh geometry={bryla} material={zasoby.materialy.betonTyl} frustumCulled={false} renderOrder={1} dispose={null} />
      <mesh geometry={bryla} material={zasoby.materialy.betonPrzod} frustumCulled={false} renderOrder={2} dispose={null} />
      <lineSegments geometry={krawedzie} material={zasoby.materialy.krawedzie} frustumCulled={false} renderOrder={3} dispose={null} />
    </>
  );
});

const RysyBelki = memo(function RysyBelki({ model, zasoby, rysy }: { model: Model; zasoby: Zasoby; rysy: readonly Rysa[] }) {
  const { przekroj, zbrojenie } = model.projekt;
  const geometria = useZwalniane(() => {
    const w = wstegiRys(model, rysy);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(w.position, 3));
    g.setAttribute('normal', new BufferAttribute(w.normal, 3));
    g.setAttribute('aKier', new BufferAttribute(w.aKier, 3));
    g.setAttribute('aRysa', new BufferAttribute(w.aRysa, 4));
    g.setIndex(new BufferAttribute(w.indeksy, 1));
    return g;
  }, [rysy, przekroj, zbrojenie]);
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

function danePretow(model: Model): DaneEgzemplarzy {
  const macierze: Matrix4[] = [];
  const pret: number[] = [];
  model.prety.forEach((grupa, g) => {
    const { odX, doX } = model.projekt.zbrojenie.prety[g]!;
    for (const { y, z, srednica } of grupa) {
      const r = srednica / 2000;
      pret.push(g, macierze.length, odX, doX);
      macierze.push(new Matrix4().makeScale(doX - odX, r, r).setPosition(odX, y / 1000, z / 1000));
    }
  });
  return { macierze, atrybuty: [['aPret', 4, pret]] };
}

const Prety = memo(function Prety({ model, zasoby, przeciety }: { model: Model; zasoby: Zasoby; przeciety: boolean }) {
  const { prety, obrysPretow, kola } = zasoby.materialy;
  const { zbrojenie, przekroj } = model.projekt;
  const dane = useMemo(() => danePretow(model), [zbrojenie, przekroj, model.projekt.materialy.kruszywo]);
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

const StrzemionaTypu = memo(function StrzemionaTypu({ s, zasoby }: { s: Strzemiona; zasoby: Zasoby }) {
  const material = useZwalniane(() => zasoby.materialStrzemion(s.srednica, s.strefa[0] === POZA_STREFAMI), [zasoby, s.srednica, s.strefa[0] === POZA_STREFAMI]);
  const dane = useMemo<DaneEgzemplarzy>(() => ({
    macierze: s.x.map((x) => new Matrix4().makeTranslation(x, 0, 0)),
    atrybuty: [['aNumer', 1, s.x.map((_, i) => s.odNumeru + i)], ['aStrefa', 1, s.strefa]],
  }), [s]);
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

/** Pojazd ma kilka osi, a zaznacza się go jako całość, więc każda oś dostaje numer pierwszej. */
const daneWyposazenia = (e: readonly Egzemplarz[], elementy: readonly Element[]): DaneEgzemplarzy => ({
  macierze: e.map((q) => q.macierz),
  atrybuty: [['aCecha', 4, e.flatMap((q) => {
    const { rodzaj, id } = elementy[q.element]!.zaznaczenie;
    return [q.kx, q.ky, elementy.findIndex((v) => v.zaznaczenie.id === id && v.zaznaczenie.rodzaj === rodzaj), q.neutralny ? 1 : 0];
  })]],
});

const WyposazenieBelki = memo(function WyposazenieBelki({ w, zasoby }: { w: Wyposazenie; zasoby: Zasoby }) {
  const { wyposazenie, pasy } = zasoby.materialy;
  const dane = useMemo(() => ({
    walce: daneWyposazenia(w.walce, w.elementy), stozki: daneWyposazenia(w.stozki, w.elementy),
    pudla: daneWyposazenia(w.pudla, w.elementy), luki: daneWyposazenia(w.luki, w.elementy),
  }), [w]);
  const walce = usePowielone(geometriaWalca, [], wyposazenie, dane.walce);
  const stozki = usePowielone(geometriaStozka, [], wyposazenie, dane.stozki);
  const pudla = usePowielone(geometriaPudla, [], wyposazenie, dane.pudla);
  const luki = usePowielone(geometriaLuku, [], wyposazenie, dane.luki);
  const sciany = useZwalniane(() => geometriaPasow(w.pasy), [w.pasy]);
  return (
    <>
      <primitive object={walce} />
      <primitive object={stozki} />
      <primitive object={pudla} />
      <primitive object={luki} visible={w.luki.length > 0} />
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
      const naKoncu = p.rodzaj === 'utwierdzenie' && (p.x === 0 || p.x === L);
      const stopa: Vector3 = uStopy.value[i]!;
      if (naKoncu) stopa.set(p.x + (p.x === 0 ? -1 : 1) * 0.35 * h, 0.3 * h, b + 0.2 * h);
      else stopa.set(p.x, Math.max(p.szerokosc / 2000, 0.16 * h), 0.55 * (model.geometria.pasma[0]!.b / 1000));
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

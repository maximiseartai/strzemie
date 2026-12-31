import { useCallback, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { type BufferGeometry, Color, type InstancedMesh, type Material, Matrix4 } from 'three';
import type { Model } from '@strzemie/silnik';
import { naHex } from '../ui/kolor.ts';
import { geometriaPreta, geometriaStrzemienia } from './geometrie.ts';
import { usePowielone, useZwalniane, type DaneEgzemplarzy } from './powielone.ts';
import type { Zasoby } from './shadery.ts';
import { falaOdLewej, przesuniete, wypadanie, zmianaZbrojenia, zmieniaMiejsce, type PretWZmianie, type StrzemieWZmianie, type TypStrzemionWZmianie } from './zmiana-zbrojenia.ts';

export interface ZmianaNaOczach {
  klucz: string;
  przed: Model;
  trwa: boolean;
  odRazu: boolean;
  opoznienieS: number;
  onKoniec: () => void;
}

interface Props extends Omit<ZmianaNaOczach, 'klucz'> {
  po: Model;
  spadek: number;
  zasoby: Zasoby;
}

interface Otoczenie {
  dlugosc: number;
  spadek: number;
}

interface Zegar {
  postep: () => number;
  zapalone: () => boolean;
}

const TRWANIE_S = 1.4;

const ZAPALONE_NA_S = 0.45;

const NAJDLUZSZA_KLATKA_S = 0.1;

const NIEWIDOCZNY = new Matrix4().makeScale(0, 0, 0);

const slad = (postep: number, macierz: Matrix4): Matrix4 => (postep > 0 ? macierz : NIEWIDOCZNY);

function macierzPreta({ odM, doM, promienM, y, z, dokad }: PretWZmianie, postep: number, { spadek }: Otoczenie): Matrix4 {
  if (dokad) return new Matrix4().makeScale(doM - odM, promienM, promienM).setPosition(odM, przesuniete(y, dokad.y, postep), przesuniete(z, dokad.z, postep));

  const { wDol, rozmiar } = wypadanie(postep);

  return new Matrix4().makeScale(doM - odM, promienM * rozmiar, promienM * rozmiar).setPosition(odM, y - wDol * (spadek + y), z);
}

const sladPreta = ({ odM, doM, promienM, y, z }: PretWZmianie, postep: number): Matrix4 => slad(postep, new Matrix4().makeScale(doM - odM, promienM, promienM).setPosition(odM, y, z));

function macierzStrzemienia({ x, dokad }: StrzemieWZmianie, postep: number, { dlugosc, spadek }: Otoczenie): Matrix4 {
  if (dokad !== null) return new Matrix4().makeTranslation(przesuniete(x, dokad, postep), 0, 0);

  const { wDol, rozmiar } = wypadanie(falaOdLewej(postep, x / dlugosc));

  return new Matrix4().makeScale(1, rozmiar, rozmiar).setPosition(x, -wDol * spadek, 0);
}

const sladStrzemienia = ({ x }: StrzemieWZmianie, postep: number, { dlugosc }: Otoczenie): Matrix4 => slad(falaOdLewej(postep, x / dlugosc), new Matrix4().makeTranslation(x, 0, 0));

const atrybutyPretow = (prety: readonly PretWZmianie[]): DaneEgzemplarzy['atrybuty'] => [['aPret', 4, prety.flatMap((q) => [q.grupa, q.numer, q.odM, q.doM])]];

const atrybutyStrzemion = (strzemiona: readonly StrzemieWZmianie[]): DaneEgzemplarzy['atrybuty'] => [['aNumer', 1, strzemiona.map((_, i) => i)], ['aStrefa', 1, strzemiona.map((s) => s.strefa)]];

interface PropsWarstwy<T> {
  elementy: readonly T[];
  geometria: () => BufferGeometry;
  atrybuty: (elementy: readonly T[]) => DaneEgzemplarzy['atrybuty'];
  macierz: (e: T, postep: number) => Matrix4;
  material: Material;
  zapalony?: Material;
  zegar: Zegar;
}

function Warstwa<T>({ elementy, geometria, atrybuty, macierz, material, zapalony = material, zegar }: PropsWarstwy<T>) {
  const naStarcie = useMemo<DaneEgzemplarzy>(() => ({ macierze: elementy.map((e) => macierz(e, zegar.postep())), atrybuty: atrybuty(elementy) }), [elementy, atrybuty, macierz, zegar]);
  const siatka: InstancedMesh = usePowielone(geometria, [geometria], material, naStarcie);

  useFrame(() => {
    const postep = zegar.postep();

    siatka.material = zegar.zapalone() ? zapalony : material;
    elementy.forEach((e, i) => siatka.setMatrixAt(i, macierz(e, postep)));
    siatka.instanceMatrix.needsUpdate = true;
  }, -1);

  return <primitive object={siatka} />;
}

export function ZbrojenieWZmianie({ przed, po, trwa, odRazu, opoznienieS, onKoniec, spadek, zasoby }: Props) {
  const { prety, typy } = useMemo(() => zmianaZbrojenia(przed, po), [przed, po]);
  const otoczenie = useMemo<Otoczenie>(() => ({ dlugosc: przed.projekt.belka.dlugosc, spadek }), [przed, spadek]);
  const czas = useRef({ minelo: odRazu ? Infinity : 0, skonczone: odRazu }).current;

  const zegar = useMemo<Zegar>(() => ({
    postep: () => Math.min(Math.max((czas.minelo - opoznienieS) / TRWANIE_S, 0), 1),
    zapalone: () => czas.minelo > opoznienieS - ZAPALONE_NA_S,
  }), [czas, opoznienieS]);

  useFrame(({ invalidate }, dt) => {
    if (!trwa || czas.skonczone) return;

    czas.minelo += Math.min(dt, NAJDLUZSZA_KLATKA_S);
    invalidate();

    if (zegar.postep() < 1) return;

    czas.skonczone = true;
    onKoniec();
  }, -2);

  const kolor = useMemo(() => new Color(naHex('var(--chwyt)')), []);
  const zapalony = useZwalniane(() => zasoby.materialWyrozniony('pret', kolor, false), [zasoby, kolor]);
  const przerywany = useZwalniane(() => zasoby.materialWyrozniony('pret', kolor, true), [zasoby, kolor]);
  const [stojace, zmieniane] = useMemo(() => [prety.filter((q) => !zmieniaMiejsce(q)), prety.filter(zmieniaMiejsce)], [prety]);
  const macierz = useCallback((q: PretWZmianie, postep: number) => macierzPreta(q, postep, otoczenie), [otoczenie]);
  const wspolne = { geometria: geometriaPreta, atrybuty: atrybutyPretow, zegar };

  return (
    <>
      <Warstwa {...wspolne} elementy={stojace} macierz={macierz} material={zasoby.materialy.prety} />
      <Warstwa {...wspolne} elementy={zmieniane} macierz={macierz} material={zasoby.materialy.prety} zapalony={zapalony} />
      <Warstwa {...wspolne} elementy={zmieniane} macierz={sladPreta} material={przerywany} />
      {typy.map((typ) => <StrzemionaWZmianie key={typ.klucz} typ={typ} zegar={zegar} otoczenie={otoczenie} zasoby={zasoby} kolor={kolor} />)}
    </>
  );
}

function StrzemionaWZmianie({ typ: { osie, srednica, strzemiona }, zegar, otoczenie, zasoby, kolor }: { typ: TypStrzemionWZmianie; zegar: Zegar; otoczenie: Otoczenie; zasoby: Zasoby; kolor: Color }) {
  const zwykly = useZwalniane(() => zasoby.materialStrzemion(srednica, false), [zasoby, srednica]);
  const zapalony = useZwalniane(() => zasoby.materialWyrozniony('strzemie', kolor, false), [zasoby, kolor]);
  const przerywany = useZwalniane(() => zasoby.materialWyrozniony('strzemie', kolor, true), [zasoby, kolor]);
  const [zostaja, wypadaja] = useMemo(() => [strzemiona.filter((s) => s.dokad !== null), strzemiona.filter((s) => s.dokad === null)], [strzemiona]);
  const geometria = useCallback(() => geometriaStrzemienia(osie, srednica), [osie, srednica]);
  const macierz = useCallback((s: StrzemieWZmianie, postep: number) => macierzStrzemienia(s, postep, otoczenie), [otoczenie]);
  const macierzSladu = useCallback((s: StrzemieWZmianie, postep: number) => sladStrzemienia(s, postep, otoczenie), [otoczenie]);
  const wspolne = { geometria, atrybuty: atrybutyStrzemion, zegar };

  return (
    <>
      <Warstwa {...wspolne} elementy={zostaja} macierz={macierz} material={zwykly} />
      <Warstwa {...wspolne} elementy={wypadaja} macierz={macierz} material={zwykly} zapalony={zapalony} />
      <Warstwa {...wspolne} elementy={wypadaja} macierz={macierzSladu} material={przerywany} />
    </>
  );
}

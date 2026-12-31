import { useCallback, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { type InstancedMesh, Matrix4 } from 'three';
import type { Model } from '@strzemie/silnik';
import { geometriaPreta, geometriaStrzemienia } from './geometrie.ts';
import { usePowielone, useZwalniane, type DaneEgzemplarzy } from './powielone.ts';
import type { Zasoby } from './shadery.ts';
import { falaOdLewej, przesuniete, wypadanie, zmianaZbrojenia, type PretWZmianie, type StrzemieWZmianie, type TypStrzemionWZmianie } from './zmiana-zbrojenia.ts';

export interface ZmianaNaOczach {
  klucz: string;
  przed: Model;
  trwa: boolean;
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

const TRWANIE_S = 1.4;

const NAJDLUZSZA_KLATKA_S = 0.1;

function macierzPreta({ odM, doM, promienM, y, z, dokad }: PretWZmianie, postep: number, { spadek }: Otoczenie): Matrix4 {
  if (dokad) return new Matrix4().makeScale(doM - odM, promienM, promienM).setPosition(odM, przesuniete(y, dokad.y, postep), przesuniete(z, dokad.z, postep));

  const { wDol, rozmiar } = wypadanie(postep);

  return new Matrix4().makeScale(doM - odM, promienM * rozmiar, promienM * rozmiar).setPosition(odM, y - wDol * (spadek + y), z);
}

function macierzStrzemienia({ x, dokad }: StrzemieWZmianie, postep: number, { dlugosc, spadek }: Otoczenie): Matrix4 {
  if (dokad !== null) return new Matrix4().makeTranslation(przesuniete(x, dokad, postep), 0, 0);

  const { wDol, rozmiar } = wypadanie(falaOdLewej(postep, x / dlugosc));

  return new Matrix4().makeScale(1, rozmiar, rozmiar).setPosition(x, -wDol * spadek, 0);
}

function wpisz<T>(siatka: InstancedMesh, elementy: readonly T[], macierz: (e: T) => Matrix4): void {
  elementy.forEach((e, i) => siatka.setMatrixAt(i, macierz(e)));
  siatka.instanceMatrix.needsUpdate = true;
}

export function ZbrojenieWZmianie({ przed, po, trwa, opoznienieS, onKoniec, spadek, zasoby }: Props) {
  const zmiana = useMemo(() => zmianaZbrojenia(przed, po), [przed, po]);
  const otoczenie = useMemo<Otoczenie>(() => ({ dlugosc: przed.projekt.belka.dlugosc, spadek }), [przed, spadek]);
  const zegar = useRef({ minelo: 0, skonczone: false }).current;
  const postep = useCallback(() => Math.min(Math.max((zegar.minelo - opoznienieS) / TRWANIE_S, 0), 1), [zegar, opoznienieS]);

  const pretyNaStarcie = useMemo<DaneEgzemplarzy>(() => ({
    macierze: zmiana.prety.map((q) => macierzPreta(q, 0, otoczenie)),
    atrybuty: [['aPret', 4, zmiana.prety.flatMap((q) => [q.grupa, q.numer, q.odM, q.doM])]],
  }), [zmiana, otoczenie]);

  const prety = usePowielone(geometriaPreta, [], zasoby.materialy.prety, pretyNaStarcie);

  useFrame(({ invalidate }, dt) => {
    if (!trwa || zegar.skonczone) return;

    zegar.minelo += Math.min(dt, NAJDLUZSZA_KLATKA_S);
    wpisz(prety, zmiana.prety, (q) => macierzPreta(q, postep(), otoczenie));

    if (postep() < 1) invalidate();
    else {
      zegar.skonczone = true;
      onKoniec();
    }
  }, -1);

  return (
    <>
      <primitive object={prety} />
      {zmiana.typy.map((typ) => <StrzemionaWZmianie key={typ.srednica} typ={typ} postep={postep} otoczenie={otoczenie} zasoby={zasoby} />)}
    </>
  );
}

function StrzemionaWZmianie({ typ, postep, otoczenie, zasoby }: { typ: TypStrzemionWZmianie; postep: () => number; otoczenie: Otoczenie; zasoby: Zasoby }) {
  const { strzemiona, osie, srednica } = typ;
  const material = useZwalniane(() => zasoby.materialStrzemion(srednica, false), [zasoby, srednica]);

  const naStarcie = useMemo<DaneEgzemplarzy>(() => ({
    macierze: strzemiona.map((s) => macierzStrzemienia(s, 0, otoczenie)),
    atrybuty: [['aNumer', 1, strzemiona.map((_, i) => i)], ['aStrefa', 1, strzemiona.map((s) => s.strefa)]],
  }), [strzemiona, otoczenie]);

  const siatka = usePowielone(() => geometriaStrzemienia(osie, srednica), [typ], material, naStarcie);

  useFrame(() => wpisz(siatka, strzemiona, (s) => macierzStrzemienia(s, postep(), otoczenie)), -1);

  return <primitive object={siatka} />;
}

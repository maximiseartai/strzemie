import { useEffect, useLayoutEffect, useMemo } from 'react';
import { type BufferGeometry, InstancedBufferAttribute, InstancedMesh, type Material, type Matrix4 } from 'three';

interface Zwalniane {
  dispose: () => void;
}

export function useZwalniane<T extends Zwalniane>(utworz: () => T, zaleznosci: readonly unknown[]): T {
  const zasob = useMemo(utworz, zaleznosci);

  useEffect(() => () => zasob.dispose(), [zasob]);

  return zasob;
}

export interface DaneEgzemplarzy {
  macierze: readonly Matrix4[];
  atrybuty: readonly (readonly [nazwa: string, skladowych: number, wartosci: readonly number[]])[];
}

const NAJMNIEJSZA_POJEMNOSC = 4;

export function usePowielone(utworz: () => BufferGeometry, zaleznosci: readonly unknown[], material: Material, d: DaneEgzemplarzy, porzadek = 0): InstancedMesh {
  const ile = d.macierze.length;
  const pojemnoscNaZapas = 2 ** Math.ceil(Math.log2(Math.max(ile, NAJMNIEJSZA_POJEMNOSC)));

  const geometria = useZwalniane(() => {
    const g = utworz();

    for (const [nazwa, skladowych] of d.atrybuty) g.setAttribute(nazwa, new InstancedBufferAttribute(new Float32Array(pojemnoscNaZapas * skladowych), skladowych));

    return g;
  }, [pojemnoscNaZapas, ...zaleznosci]);

  const siatka = useZwalniane(() => {
    const m = new InstancedMesh(geometria, material, pojemnoscNaZapas);
    m.frustumCulled = false;
    m.renderOrder = porzadek;

    return m;
  }, [geometria, material]);

  useLayoutEffect(() => {
    siatka.count = ile;
    d.macierze.forEach((m, i) => siatka.setMatrixAt(i, m));
    siatka.instanceMatrix.needsUpdate = true;

    for (const [nazwa, , wartosci] of d.atrybuty) {
      const atrybut = geometria.getAttribute(nazwa);
      atrybut.array.set(wartosci);
      atrybut.needsUpdate = true;
    }
  }, [siatka, geometria, d, ile]);

  return siatka;
}

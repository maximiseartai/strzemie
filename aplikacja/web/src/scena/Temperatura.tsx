/** Przepisuje temperaturę na kartę graficzną. Suwak minut zmienia tylko tę jedną teksturę, więc React nie rysuje sceny na nowo. */
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import type { AnalizaPozarowa, Model } from '@strzemie/silnik';
import { obrazTemperatury } from '../pozar/obraz.ts';
import { poczatkowaMinuta, useSuwak } from '../pozar/stan.ts';
import type { Zasoby } from './shadery.ts';
import { daneTekstury } from './dane-tekstury.ts';

export function Temperatura({ model, pozar, zasoby }: { model: Model; pozar: AnalizaPozarowa; zasoby: Zasoby }) {
  const invalidate = useThree((s) => s.invalidate);
  const obraz = useMemo(() => obrazTemperatury(model.geometria, pozar.pole), [model.geometria, pozar.pole]);
  const poczatkowa = poczatkowaMinuta(model.projekt, pozar);
  useLayoutEffect(() => {
    const { temperatura, uniformy: { uPoleT } } = zasoby;
    const { z: [z0, z1], y: [y0, y1] } = obraz;
    uPoleT.value.set(y0 / 1000, z0 / 1000, 1000 / (y1 - y0), 1000 / (z1 - z0));
    const przepisz = () => {
      obraz.wpisz(useSuwak.getState().minuta ?? poczatkowa, daneTekstury(temperatura));
      temperatura.needsUpdate = true;
      invalidate();
    };
    przepisz();
    return useSuwak.subscribe(przepisz);
  }, [obraz, poczatkowa, zasoby, invalidate]);
  return null;
}

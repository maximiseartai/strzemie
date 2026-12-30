/** Kroki sprawdzenia razem z wielkościami, o które pytają na studiach, a których norma nie każe porównać z niczym innym. */
import { useMemo } from 'react';
import { strefaWStacji, wspolczynnikiMaterialow, type Krok, type Model, type WynikAnalizy } from '@strzemie/silnik';
import { najblizszaStacja } from '../przekroj/odczyt.ts';
import { useAnaliza, useSlad } from '../stan/analiza.ts';

/** ξ_eff, ζ_eff i stopień zbrojenia w miejscu miarodajnym na zginanie. Puste, gdy belka zgina się też w bok albo nie jest zginana. */
function krokiStrefy({ model, analiza: a }: Extract<WynikAnalizy, { ok: true }>): Krok[] {
  const zginanie = a.sprawdzenia.find((s) => s.id === 'zginanie');
  if (model.przestrzen || !zginanie || zginanie.x === null) return [];
  const i = najblizszaStacja(a.x, zginanie.x, a.wytezenia.zginanie);
  const { Mmin, Mmax } = a.sgnPrzesunieta;
  const strona = -Mmin[i]! / a.nosnosci.MRdGora[i]! > Mmax[i]! / a.nosnosci.MRdDol[i]! ? 'gora' : 'dol';
  const { parametry } = model.projekt;
  const wSytuacji: Model = { ...model, projekt: { ...model.projekt, parametry: { ...parametry, ...wspolczynnikiMaterialow(parametry, zginanie.sytuacja ?? 'trwala') } } };
  const slad: Krok[] = [];
  strefaWStacji(wSytuacji, i, strona, slad);
  return slad;
}

/** Ostatni krok to wykorzystanie, więc nowe stoją przed nim. */
export function useKroki(id: string): Krok[] {
  const kroki = useSlad(id);
  const wynik = useAnaliza();
  return useMemo(() => {
    if (id !== 'zginanie' || !wynik.ok || kroki.length === 0) return kroki;
    return [...kroki.slice(0, -1), ...krokiStrefy(wynik), kroki.at(-1)!];
  }, [id, kroki, wynik]);
}

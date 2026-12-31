/** Wykres rysowany wprost na bryle: skąd bierze wartości, jak jest wysoki i gdzie stoi jego największa liczba. */
import { Vector3 } from 'three';
import { obrotBelki, type Geometria, type Model, type PolaStanu, type Tablica } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { WYKRES_DO_PODLOGI } from './kadr.ts';
import type { MiejsceEtykiety } from './obciazenia.ts';
import type { WykresPol } from './pola.ts';
import { odksztalc, przechyl, type Cel } from './wskazanie.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

export type WielkoscNaBelce = 'M' | 'V';

/** Tyle z największej wartości ma jeszcze sens podpisywać. Mniejszy wykres to kreska przy belce. */
const WIDAC = 0.05;

const najwieksza = (t: ArrayLike<number> | null | undefined): number => {
  let naj = 0;
  for (let i = 0; i < (t?.length ?? 0); i++) if (Math.abs(wymagane(t?.[i], 'wartość')) > naj) naj = Math.abs(wymagane(t?.[i], 'wartość'));
  return naj;
};

/** Obie płaszczyzny mają jedną skalę, więc od razu widać, który moment jest większy. */
export const najwiekszaNaBelce = ({ sily }: PolaStanu, w: WielkoscNaBelce): number => Math.max(najwieksza(sily[w]), najwieksza(sily.bok?.[w]));

/** Okrągła liczba nad największą wartością. Skala trzyma się jej, więc większe obciążenie daje na obrazie większy wykres. */
export function pelnaSkala(max: number): number {
  if (!(max > 0)) return 1;
  const rzad = 10 ** Math.floor(Math.log10(max));
  return ([1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k * rzad >= max * (1 - 1e-9)) ?? 10) * rzad;
}

/**
 * Wartości do tablicy pól. Moment leży po stronie rozciąganej: dodatni rozciąga spód i przód. Siła poprzeczna dodatnia idzie w górę
 * i do tyłu, tak jak na zwykłym wykresie widzianym z boku i z góry.
 */
export function wykresPol({ x, sily }: PolaStanu, w: WielkoscNaBelce, max: number, podloga: number): WykresPol {
  return { x, pion: sily[w], bok: sily.bok?.[w] ?? null, skala: ((w === 'M' ? 1 : -1) * WYKRES_DO_PODLOGI * podloga) / max };
}

/** Ściany, z których wychodzi wykres w bok: przód, tył i wysokość środka tej części przekroju, która wystaje najdalej, m. */
export function scianyBoczne({ obrys, szerokoscCalkowita: { od, do: dokad } }: Geometria): Vector3 {
  const skrajne = obrys.filter((p) => p.z > dokad - 1 || p.z < od + 1);
  const y = skrajne.reduce((s, p) => s + p.y, 0) / skrajne.length;
  return new Vector3(dokad / 1000, od / 1000, y / 1000);
}

export interface PodpisWykresu {
  tekst: string;
  /** W którą stronę wykres odstaje od belki. */
  ku: Vector3;
  miejsca: () => readonly MiejsceEtykiety[];
}

/** Po jednej liczbie przy szczycie każdego wykresu. */
export function podpisyWykresu(cel: Pick<Cel, 'model' | 'obraz'>, { x: stacje, sily }: PolaStanu, w: WielkoscNaBelce, { skala }: WykresPol): PodpisWykresu[] {
  const { model } = cel;
  const [przod, tyl, yBoku] = scianyBoczne(model.geometria).toArray();
  const wszystkich = Math.max(najwieksza(sily[w]), najwieksza(sily.bok?.[w]));
  const podpis = (t: Tablica, wBok: boolean): PodpisWykresu[] => {
    const max = najwieksza(t);
    if (max < 0.05 || max < WIDAC * wszystkich) return [];
    const i = t.findIndex((v) => Math.abs(v) >= max * (1 - 1e-9));
    const [x, wysokosc] = [element(stacje, i), element(t, i) * skala];
    const ku = wBok ? new Vector3(0, 0, Math.sign(wysokosc)) : new Vector3(0, -Math.sign(wysokosc), 0);
    const naWykresie = (dalej: number): Vector3 => {
      const sciana = wBok ? new Vector3(x, yBoku, wysokosc < 0 ? tyl : przod) : new Vector3(x, wysokosc < 0 ? model.geometria.h / 1000 : 0, 0);
      return odksztalc(cel, sciana).add(przechyl(model, ku.clone().multiplyScalar(Math.abs(wysokosc) + dalej)));
    };
    const odstep = 0.045 * (model.geometria.h / 1000 + model.projekt.belka.dlugosc / 10);
    return [{ tekst: zJednostka(element(t, i), w === 'M' ? 'moment' : 'sila'), ku, miejsca: () => [1, 2.5, 4, 5.5].map((k) => ({ punkt: naWykresie(k * odstep), strona: 'na' })) }];
  };
  return [...podpis(sily[w], false), ...(sily.bok ? podpis(sily.bok[w], true) : [])];
}

/** Cosinus i sinus przechylenia belki, dokładne dla belki, która stoi prosto. */
export function obrotWUniformie(model: Model): [number, number] {
  const kat = (obrotBelki(model.projekt) * Math.PI) / 180;
  return kat === 0 ? [1, 0] : [Math.cos(kat), Math.sin(kat)];
}

/**
 * Kierunki: rozkład obciążeń na osie przekroju, to, jak podpory trzymają belkę w bok i wzdłuż, i pytanie, czy belka w ogóle ma
 * drugi kierunek. Belka obciążona tylko w pionie idzie starą drogą, więc jej wyniki i czas się nie zmieniają.
 *
 * Wszystkie siły i momenty odnoszą się do osi przekroju. Belka obrócona o spadek dachu ma je obrócone razem z sobą.
 */
import { DOMYSLNE } from '../domyslne.ts';
import { trzyma, type Podpora } from '../podpory.ts';
import type { Obciazenie, Projekt } from '../schemat.ts';

/** W pionie i w bok to dwie płaszczyzny zginania: `pion` widać z boku, a `bok` z góry. */
export type Plaszczyzna = 'pion' | 'bok';

/** Część siły w każdym kierunku: w dół, ku patrzącemu i w stronę prawego końca belki. */
export interface Skladowe {
  pion: number;
  bok: number;
  wzdluz: number;
}

/** Sinus i cosinus kąta w stopniach, dokładne dla wielokrotności 90°, żeby siła czysto boczna nie miała śladowej części pionowej. */
export function sinCos(stopnie: number): [number, number] {
  switch (((stopnie % 360) + 360) % 360) {
    case 0: return [0, 1];
    case 90: return [1, 0];
    case 180: return [0, -1];
    case 270: return [-1, 0];
    default: return [Math.sin((stopnie * Math.PI) / 180), Math.cos((stopnie * Math.PI) / 180)];
  }
}

/** @param obrot obrót przekroju. Kąt obciążenia liczy się od pionu, a wynik jest w osiach przekroju. */
export function skladowe({ kat, pochylenie }: { kat?: number | undefined; pochylenie?: number | undefined }, obrot: number): Skladowe {
  const [sinA, cosA] = sinCos((kat ?? DOMYSLNE.kat) - obrot);
  const [sinB, cosB] = sinCos(pochylenie ?? DOMYSLNE.pochylenie);
  return { pion: cosB * cosA, bok: cosB * sinA, wzdluz: sinB };
}

export const obrotBelki = ({ belka }: Projekt): number => belka.obrot ?? DOMYSLNE.obrot;

/** Jak podpora trzyma belkę w bok. Bez danych tak samo jak w pionie, także z tą samą sztywnością. */
export const podporaWBok = ({ wBok, wiezy }: Podpora): NonNullable<Podpora['wBok']> => wBok ?? { przesuw: wiezy.pion, obrot: wiezy.obrot };

/** Czy podpora w ogóle przytrzymuje belkę w bok. */
export const trzymaWBok = (p: Podpora): boolean => trzyma(podporaWBok(p).przesuw) || trzyma(podporaWBok(p).obrot);

/** Numery podpór, które trzymają belkę wzdłuż. */
export const podporyWzdluz = ({ belka: { podpory } }: Projekt): number[] => podpory.flatMap((p, i) => (trzyma(p.wiezy.wzdluz) ? [i] : []));

/** Czy dwie podpory trzymają wzdłuż tę samą, nieprzeciętą część belki. Tylko wtedy zmiana jej długości daje siłę. */
export function spietaWzdluz({ belka: { podpory, przeguby = [] } }: Projekt): boolean {
  const rozciete = przeguby.filter((g) => g.zwalnia.wzdluz).map((g) => g.x);
  const trzymajace = podpory.filter((p) => trzyma(p.wiezy.wzdluz)).map((p) => p.x).sort((a, b) => a - b);
  return trzymajace.slice(1).some((x, i) => !rozciete.some((g) => g > trzymajace[i]! && g < x));
}

/** Czy coś trzyma belkę z boku na całej długości. Przy kątowym mówi o tym też sam przekrój. */
export const trzymanaZBoku = ({ belka, przekroj }: Projekt): boolean =>
  (belka.stezonaZBoku ?? DOMYSLNE.stezonaZBoku) || (przekroj.ksztalt === 'katowy' && przekroj.usztywniony);

/** Co belka przenosi oprócz zginania w pionie. */
export interface Przestrzen {
  /** Wygina się w bok. Fałsz, gdy trzyma ją strop: wtedy siły boczne idą w niego. */
  bok: boolean;
  /** Ma siłę podłużną. */
  N: boolean;
  /** Trzyma ją strop, więc oś obojętna zostaje pozioma. */
  trzymana: boolean;
}

/** null = tylko zginanie w pionie. */
export function przestrzenBelki(projekt: Projekt): Przestrzen | null {
  const trzymana = trzymanaZBoku(projekt);
  const obrot = obrotBelki(projekt);
  const ciezar = projekt.ciezarWlasny && obrot !== 0;
  // Kątownik zgina się w bok nawet od pionowego obciążenia, bo jego osie główne są pochylone.
  const bok = !trzymana && (ciezar || projekt.przekroj.ksztalt === 'katowy' || projekt.obciazenia.some((o) => maBok(o, obrot)));
  const N = projekt.obciazenia.some((o) => maPodluzna(o, projekt));
  const naDachu = trzymana && (ciezar || projekt.obciazenia.some((o) => maBok(o, obrot)));
  return bok || N || naDachu ? { bok, N, trzymana } : null;
}

function maBok(o: Obciazenie, obrot: number): boolean {
  switch (o.rodzaj) {
    case 'sila':
    case 'liniowe':
      return skladowe(o, obrot).bok !== 0 || skladowe(o, obrot).pion !== 1;
    case 'moment':
      return sinCos((o.kat ?? DOMYSLNE.kat) - obrot)[1] !== 1;
    case 'pojazd':
      return obrot !== 0 || (o.poziome?.H ?? 0) > 0;
    case 'temperatura':
      return (o.roznicaBok ?? 0) !== 0;
    case 'skrecajacy':
    case 'skrecajace_liniowe':
      return false;
    default:
      return o satisfies never;
  }
}

function maPodluzna(o: Obciazenie, projekt: Projekt): boolean {
  if (o.rodzaj === 'temperatura') return (o.rownomierna ?? 0) !== 0 && spietaWzdluz(projekt);
  return (o.rodzaj === 'sila' || o.rodzaj === 'liniowe') && (o.pochylenie ?? DOMYSLNE.pochylenie) !== 0;
}

/** Reakcje do wymiarowania podpór: najmniejsza i największa ze wszystkich układów obciążeń, a nie z jednego. */
import { DOMYSLNE, type Analiza, type IdStanu, type Podpora, type Projekt, type ZakresReakcji } from '@strzemie/silnik';
import type { Wielkosc } from '../format.ts';

export type StanReakcji = Exclude<IdStanu, 'teraz'>;

/** Podporę projektuje się na siły obliczeniowe, więc przy obciążeniach pokazanych jak położone podajemy właśnie je. */
export const stanReakcji = (stan: IdStanu): StanReakcji => (stan === 'teraz' ? 'sgn' : stan);

export interface ReakcjaPodpory {
  podpora: Podpora;
  zakres: ZakresReakcji;
  /** Obliczeniowa siła, którą trzeba przytrzymać belkę, żeby się nie uniosła, kN. 0 = belka leży sama. */
  przytrzymaj: number;
  /** Czy kotwa jest na to za słaba albo jej nie ma. */
  odrywaSie: boolean;
}

/** Mniejsza siła to zaokrąglenie, kN. */
const PROG = 0.05;

/** Od lewej. */
export function reakcjePodpor(projekt: Projekt, { obwiednieReakcji }: Pick<Analiza, 'obwiednieReakcji'>, stan: StanReakcji): ReakcjaPodpory[] {
  return [...projekt.belka.podpory].sort((a, b) => a.x - b.x).flatMap((podpora) => {
    const w = (s: keyof Analiza['obwiednieReakcji']) => obwiednieReakcji[s].find((r) => r.idPodpory === podpora.id);
    const zakres = w(stan);
    if (!zakres) return [];
    // Utwierdzenie trzyma belkę w obie strony, więc nie może się od niego oderwać.
    const unosi = podpora.rodzaj === 'utwierdzenie' ? 0 : -Math.min(w('sgn')?.Rmin ?? 0, w('rownowaga')?.Rmin ?? 0);
    const przytrzymaj = unosi >= PROG ? unosi : 0;
    return [{ podpora, zakres, przytrzymaj, odrywaSie: przytrzymaj - (podpora.kotwa ?? DOMYSLNE.kotwa) >= PROG }];
  });
}

export interface SkladowaReakcji {
  klucz: 'R' | 'M' | 'T';
  nazwa: string;
  format: Wielkosc;
  jednostka: string;
}

const SKLADOWE: readonly SkladowaReakcji[] = [
  { klucz: 'R', nazwa: 'siła pionowa', format: 'sila', jednostka: 'kN' },
  { klucz: 'M', nazwa: 'moment utwierdzenia', format: 'moment', jednostka: 'kNm' },
  { klucz: 'T', nazwa: 'moment skręcający', format: 'moment', jednostka: 'kNm' },
];

export const skrajne = (z: ZakresReakcji, { klucz }: SkladowaReakcji): readonly [min: number, max: number] =>
  (klucz === 'R' ? [z.Rmin, z.Rmax] : klucz === 'M' ? [z.Mmin, z.Mmax] : [z.Tmin, z.Tmax]);

/** Siła pionowa zawsze, a momenty tylko tam, gdzie nie są zerami. */
export const skladoweReakcji = (z: ZakresReakcji): SkladowaReakcji[] =>
  SKLADOWE.filter((s) => s.klucz === 'R' || skrajne(z, s).some((v) => Math.abs(v) >= PROG));

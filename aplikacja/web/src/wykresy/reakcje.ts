/** Reakcje do wymiarowania podpór: najmniejsza i największa ze wszystkich układów obciążeń, a nie z jednego. */
import { DOMYSLNE, oparta, trzyma, trzymaWBok, type Analiza, type IdStanu, type Podpora, type Projekt, type ZakresReakcji } from '@strzemie/silnik';
import type { Wielkosc } from '../format.ts';
import type { Rzut } from '@strzemie/edycja/kierunki';
import { wymagane } from '@strzemie/silnik/krotki';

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

/** Od lewej. Z góry `R` i `M` to siła i moment w bok, a podporę, która belki w bok nie trzyma, pomijamy. */
export function reakcjePodpor(projekt: Projekt, { obwiednieReakcji }: Pick<Analiza, 'obwiednieReakcji'>, stan: StanReakcji, rzut: Rzut = 'boku'): ReakcjaPodpory[] {
  return [...projekt.belka.podpory].sort((a, b) => a.x - b.x).flatMap((podpora) => {
    const w = (s: keyof Analiza['obwiednieReakcji']) => obwiednieReakcji[s].find((r) => r.idPodpory === podpora.id);
    const zakres = w(stan);
    if (!zakres) return [];
    if (rzut === 'gory') return zakres.bok && trzymaWBok(podpora) ? [{ podpora, zakres: { ...zakres, ...zakres.bok, bok: null }, przytrzymaj: 0, odrywaSie: false }] : [];
    // Utwierdzenie trzyma belkę w obie strony, więc nie może się od niego oderwać.
    const unosi = !oparta(podpora) ? 0 : -Math.min(w('sgn')?.Rmin ?? 0, w('rownowaga')?.Rmin ?? 0);
    const przytrzymaj = unosi >= PROG ? unosi : 0;
    return [{ podpora, zakres, przytrzymaj, odrywaSie: przytrzymaj - (podpora.kotwa ?? DOMYSLNE.kotwa) >= PROG }];
  });
}

export interface SkladowaReakcji {
  klucz: 'R' | 'M' | 'T' | 'bokR' | 'bokM' | 'wzdluz';
  nazwa: string;
  format: Wielkosc;
  jednostka: string;
}

const SKLADOWE: readonly SkladowaReakcji[] = [
  { klucz: 'R', nazwa: 'siła pionowa', format: 'sila', jednostka: 'kN' },
  { klucz: 'M', nazwa: 'moment utwierdzenia', format: 'moment', jednostka: 'kNm' },
  { klucz: 'bokR', nazwa: 'siła w bok', format: 'sila', jednostka: 'kN' },
  { klucz: 'bokM', nazwa: 'moment utwierdzenia w bok', format: 'moment', jednostka: 'kNm' },
  { klucz: 'wzdluz', nazwa: 'siła wzdłuż belki', format: 'sila', jednostka: 'kN' },
  { klucz: 'T', nazwa: 'moment skręcający', format: 'moment', jednostka: 'kNm' },
];

/** Te, które widać na rysunku samej podpory. Litery jak na wykładzie. */
export const SKLADOWE_PODPORY = [
  { ...wymagane(SKLADOWE[0], 'składowa'), litera: 'V' }, { ...wymagane(SKLADOWE[4], 'składowa'), litera: 'H' }, { ...wymagane(SKLADOWE[1], 'składowa'), litera: 'M' },
] as const satisfies readonly (SkladowaReakcji & { litera: string })[];

export function skrajne(z: ZakresReakcji, { klucz }: SkladowaReakcji): readonly [min: number, max: number] {
  switch (klucz) {
    case 'R': return [z.Rmin, z.Rmax];
    case 'M': return [z.Mmin, z.Mmax];
    case 'T': return [z.Tmin, z.Tmax];
    case 'bokR': return z.bok ? [z.bok.Rmin, z.bok.Rmax] : [0, 0];
    case 'bokM': return z.bok ? [z.bok.Mmin, z.bok.Mmax] : [0, 0];
    case 'wzdluz': return z.wzdluz ? [z.wzdluz.min, z.wzdluz.max] : [0, 0];
    default: return klucz satisfies never;
  }
}

/** Siła pionowa zawsze, gdy podpora trzyma w pionie, a reszta tylko tam, gdzie nie jest zerem. */
export const skladoweReakcji = ({ podpora, zakres: z }: Pick<ReakcjaPodpory, 'podpora' | 'zakres'>): SkladowaReakcji[] =>
  SKLADOWE.filter((s) => (s.klucz === 'R' && trzyma(podpora.wiezy.pion)) || skrajne(z, s).some((v) => Math.abs(v) >= PROG));

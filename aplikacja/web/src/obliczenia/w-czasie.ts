/** Oś czasu i słowa do wykresu ugięcia w czasie. */
import type { CzescWCzasie } from '@strzemie/silnik';
import { zapis } from '../format.ts';

const NAJDLUZEJ = 50 * 365;

/** Logarytmicznie, bo prawie wszystko dzieje się w pierwszym roku. Dzień zerowy też ma na osi swoje miejsce. 0 = lewy koniec, 1 = 50 lat. */
export const miejsceNaOsi = (dni: number): number => Math.log1p(dni) / Math.log1p(NAJDLUZEJ);

/** Suwak staje tylko tam, gdzie silnik policzył ugięcie, więc każda liczba na ekranie jest jego. */
export const najblizszaChwila = (czasy: readonly number[], miejsce: number): number =>
  czasy.reduce((naj, dni, i) => (Math.abs(miejsceNaOsi(dni) - miejsce) < Math.abs(miejsceNaOsi(czasy[naj]!) - miejsce) ? i : naj), 0);

export const PODZIALKI_CZASU: readonly { dni: number; nazwa: string; zawsze: boolean }[] = [
  { dni: 0, nazwa: 'od razu', zawsze: true }, { dni: 7, nazwa: 'tydzień', zawsze: false }, { dni: 28, nazwa: 'miesiąc', zawsze: true },
  { dni: 365, nazwa: 'rok', zawsze: true }, { dni: 3650, nazwa: '10 lat', zawsze: false }, { dni: NAJDLUZEJ, nazwa: '50 lat', zawsze: true },
];

const PO: Record<number, string> = {
  0: 'Zaraz po obciążeniu', 7: 'Po tygodniu', 14: 'Po 2 tygodniach', 28: 'Po miesiącu', 90: 'Po 3 miesiącach', 180: 'Po pół roku', 365: 'Po roku',
};
export const poCzasie = (dni: number): string => PO[dni] ?? (dni % 365 === 0 ? `Po ${dni / 365} latach` : `Po ${dni} dniach`);

/** Dokładność taka, jaką to przewidywanie naprawdę ma. */
export const wMilimetrach = (v: number): string => zapis(v, Math.abs(v) < 10 ? 1 : 0);

/** Zaraz po obciążeniu rachunek prawie zawsze zawyża, więc jego zakres byłby wtedy nieprawdą. */
export function zdanieChwili(czasy: readonly number[], { w, od, do: do_ }: Pick<CzescWCzasie, 'w' | 'od' | 'do'>, i: number): string {
  const [dni, ile] = [czasy[i]!, `${wMilimetrach(w[i]!)}\u202fmm`];
  const zwykle = dni === 0 ? 'mniej' : `od\u00a0${wMilimetrach(od[i]!)} do\u00a0${wMilimetrach(do_[i]!)}\u202fmm`;
  return `${poCzasie(dni)}: ${ile}, zwykle ${zwykle}`;
}

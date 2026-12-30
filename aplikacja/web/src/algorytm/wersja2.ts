/** Wyniki szybkiego algorytmu z zamkniętego testu i jego kod. Nic tu nie jest wpisane ręcznie, wszystko czyta się z plików eksperymentu. */
import type { Wielkosc } from '@strzemie/uproszczony';
import ocena from '../../../../eksperyment/wersja-2/wyniki/ocena.json';
import poCo from '../../../../eksperyment/wersja-2/wyniki/po-co.json';
import wzoryV1 from '../../../../pakiety/uproszczony/src/algorytmy.ts?raw';
import dane from './dane.json';

export { default as KOD } from '../../../../pakiety/uproszczony/src/szybki.ts?raw';

export interface WierszTestu {
  id: Wielkosc;
  /** Różnica od silnika w procentach: średnia i największa, w obie strony. */
  srednia: number;
  najwieksza: number;
}

const wiersze = ocena.wiersze.filter((w) => w.metoda === 'szybki');
const WIELKOSCI = ['m_rd_knm', 'v_rd_kn', 't_rd_knm', 'w_k_mm', 'f_mm'] as const satisfies readonly Wielkosc[];

export const TEST: readonly WierszTestu[] = WIELKOSCI.map((id) => {
  const moje = wiersze.filter((w) => w.wielkosc === id);
  const belek = moje.reduce((s, w) => s + w.liczba, 0);
  return { id, srednia: moje.reduce((s, w) => s + w.srednia * w.liczba, 0) / belek, najwieksza: Math.max(...moje.map((w) => Math.max(w.najgorsza, w.najgorszaBezpieczna ?? 0))) };
});
export const BELEK_W_TESCIE = wiersze.filter((w) => w.wielkosc === 'm_rd_knm').reduce((s, w) => s + w.liczba, 0);

/** Belek na sekundę w jednym wątku. */
export const NA_SEKUNDE = { algorytm: poCo.szybkosc.policzoneNaSekunde, silnik: poCo.szybkosc.silnikNaSekunde };

/** W ilu zadaniach silnik potwierdził najtańszą belkę, którą wybrał algorytm. */
export const POTWIERDZONE = { ile: poCo.zadania.filter((z) => z.listy.najtansze.potwierdzone[0]).length, zadan: poCo.zadania.length };

export type Wariant = 'A' | 'B' | 'C';
/** Kod pierwszej wersji. Wariant A ma dopisane, czym są jego wejścia, bo model znał tylko numery kolumn. */
export function kodPierwszej(w: Wariant): string {
  if (w === 'A') return dane.kod;
  const od = wzoryV1.indexOf(`/** Wariant ${w},`);
  const nastepny = wzoryV1.indexOf('\n/** Wariant', od);
  return wzoryV1.slice(od, nastepny < 0 ? undefined : nastepny);
}

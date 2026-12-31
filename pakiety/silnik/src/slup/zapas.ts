/** Ile razy mogą wzrosnąć wszystkie siły w słupie naraz, zanim wyczerpie się nośność. Imperfekcja i drugi rząd rosną razem z siłą, więc to nie jest odwrotność wytężenia. */
import type { DaneSlupa, MomentySlupa, SilySlupa, ZestawSil } from './dane.ts';
import { ocenaZestawow, wykorzystanieZestawu } from './ocena.ts';

export interface ZapasSlupa {
  /** 1,2 = siły mogą wzrosnąć o 20%, 0,8 = trzeba je zmniejszyć o 20%. Nieskończoność = nic nie działa. */
  mnoznik: number;
  /** Numer zestawu, który wyczerpie nośność pierwszy. */
  zestaw: number;
}

const DOKLADNOSC = 1e-4;
const NAJWIECEJ = 1e4;

/** Wszystkie siły zestawu razy `k`, także te, od których beton pełza. */
export function skalujZestaw(z: ZestawSil, k: number): ZestawSil {
  const momenty = ({ poczatek, koniec, miedzy }: MomentySlupa): MomentySlupa => ({ poczatek: k * poczatek, koniec: k * koniec, miedzy: miedzy && { min: k * miedzy.min, max: k * miedzy.max } });
  const sily = (s: SilySlupa): SilySlupa => ({ N: k * s.N, T: k * s.T, pion: momenty(s.pion), bok: momenty(s.bok), ...(s.V && { V: { pion: k * s.V.pion, bok: k * s.V.bok } }) });
  return { ...z, ...sily(z), prawieStale: z.prawieStale && sily(z.prawieStale) };
}

export function zapasSlupa(dane: DaneSlupa): ZapasSlupa {
  const ocen = ocenaZestawow(dane);
  let naj: ZapasSlupa = { mnoznik: Infinity, zestaw: 0 };
  dane.zestawy.forEach((z, zestaw) => {
    const f = (k: number) => wykorzystanieZestawu(ocen(skalujZestaw(z, k)));
    // Zestaw, który przy dotychczasowym najmniejszym mnożniku jeszcze wytrzymuje, nie zdecyduje.
    if (naj.mnoznik < Infinity && f(naj.mnoznik) <= 1) return;
    const teraz = f(1);
    if (teraz === 0) return;
    let [a, b] = [0, naj.mnoznik < Infinity ? naj.mnoznik : Math.max(1, 1.05 / Math.min(teraz, 1))];
    while (naj.mnoznik === Infinity && f(b) <= 1) {
      if (b > NAJWIECEJ) return;
      [a, b] = [b, 1.5 * b];
    }
    while (b - a > DOKLADNOSC * b) {
      const s = (a + b) / 2;
      if (f(s) <= 1) a = s;
      else b = s;
    }
    naj = { mnoznik: a, zestaw };
  });
  return naj;
}

/** Na co ktoś patrzy na stropie i co ma w ręku. Nie należy do dokumentu i nie jest zapisywane. */
import { create } from 'zustand';
import { policzSily, type Rzut, type Sily, type Teczka } from '@strzemie/strop';
import type { IdWidoku } from '../scena/kadr.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { useTeczka } from '../stan/teczka.ts';
import type { Rodzaj } from '@strzemie/edycja/linie';
import type { SztukaStropu } from '@strzemie/edycja/polaczenia';
import { wyboryDokumentu } from '../stan/wybory.ts';

export type SztukaNaEkranie = SztukaStropu;

/** Strzałka reakcji w drodze do innego elementu. */
export interface Przenoszona {
  z: SztukaNaEkranie & { podpora: string };
  /** Koniec strzałki na ekranie, px. */
  kursor: readonly [number, number];
  cel: (SztukaNaEkranie & { x?: number }) | null;
}

interface WidokStropu {
  /** Siła 1 kN na podłodze, m. null = nie stoi. */
  sila: { x: number; z: number } | null;
  /** Rośnie przy każdym postawieniu siły, więc droga pokazuje się wtedy od góry do dołu, a przy ciąganiu już nie. */
  postawiona: number;
  zaznaczona: SztukaNaEkranie | null;
  wskazana: SztukaNaEkranie | null;
  ciagnie: 'sila' | 'grubosc' | 'linia' | 'reakcja' | 'obraz' | null;
  przenoszona: Przenoszona | null;
  /** Linia rzutu w ręku albo z fokusem. */
  linia: string | null;
  /** 0 = strop złożony, 1 = widać każdy styk. */
  rozsuniecie: number;
  kamera: IdWidoku | null;
  otwarte: 'sily' | 'ogien' | null;
  /** Drugi wariant rzutu, ze wszystkim, co w nim ustawiono. */
  drugi: { rzut: Rzut; teczka: Teczka } | null;
  /** Pole z wymiarem otwarte na rzucie. */
  wymiar: { linie: Rodzaj; nr: number; x: number; y: number } | null;
}

const NA_START: WidokStropu = {
  sila: null, postawiona: 0, zaznaczona: null, wskazana: null, ciagnie: null, przenoszona: null, linia: null, rozsuniecie: 0, kamera: 'start', otwarte: null, drugi: null, wymiar: null,
};
export const useStrop = create<WidokStropu>(() => NA_START);

wyboryDokumentu.wraca(useStrop, ({ zaznaczona, otwarte }) => ({ zaznaczona, otwarte }));

export const strop = (): WidokStropu => useStrop.getState();
export const ustaw = (z: Partial<WidokStropu>): void => useStrop.setState(z);
export const odNowa = (z: Partial<WidokStropu> = {}): void => useStrop.setState({ ...NA_START, ...z });

// ---------------------------------------------------------------- siły

const pamiec = new WeakMap<Teczka, Sily>();
/** Siły całego stropu mieszczą się w klatce, więc liczą się przy każdym ruchu, a pyta o nie kilka części ekranu naraz. */
export function silyStropu(t: Teczka): Sily {
  let s = pamiec.get(t);
  if (!s) pamiec.set(t, (s = policzSily(t)));
  return s;
}
export const useSily = (): Sily => silyStropu(useTeczka((s) => s.teczka)!);

// ---------------------------------------------------------------- rozsuwanie

const CZAS_MS = 240;
let klatka = 0;
const lagodnie = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Strop rozsuwa się, gdy coś na nim wskazano, i składa, gdy nie ma już na co patrzeć. Ruch da się zawrócić w połowie. */
export function rozsun(cel: 0 | 1, odRazu = false): void {
  cancelAnimationFrame(klatka);
  const od = strop().rozsuniecie;
  if (od === cel) return;
  if (odRazu || mniejRuchu()) return ustaw({ rozsuniecie: cel });
  const start = performance.now();
  const krok = (teraz: number) => {
    const u = Math.min(Math.max((teraz - start) / CZAS_MS, 0), 1);
    ustaw({ rozsuniecie: od + (cel - od) * lagodnie(u) });
    if (u < 1) klatka = requestAnimationFrame(krok);
  };
  klatka = requestAnimationFrame(krok);
}

/** Klik w podłogę: siła staje w tym miejscu, a strop się rozsuwa. */
export function postawSile(sila: { x: number; z: number }): void {
  ustaw({ sila, zaznaczona: null, postawiona: strop().postawiona + 1 });
  rozsun(1);
}
export function zaznaczSztuke(zaznaczona: SztukaNaEkranie | null): void {
  ustaw({ zaznaczona, sila: null });
  rozsun(zaznaczona ? 1 : 0);
}
/** Kto odchodzi od zaznaczonej rzeczy, kończy też porównywanie z poprzednim stropem. */
export function odznacz(): void {
  useTeczka.setState({ przed: null });
  ustaw({ sila: null, zaznaczona: null });
  rozsun(0);
}

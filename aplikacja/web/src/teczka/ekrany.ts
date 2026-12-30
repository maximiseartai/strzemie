/**
 * Jedyne miejsce, w którym strop zna ekrany słupa i stopy. Opis: rozdział „Strop” w kontrakcie ekranów i docs/STROP.md.
 *
 * null = ekranu jeszcze nie ma. Klik w taki element pokazuje jego siły w pasku i mówi, że nośności program tu nie sprawdza.
 */
import type { SilySztuki, Slup, Stopa, Teczka, ZestawSil } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';

export interface DoOtwarcia {
  teczka: Teczka;
  nazwa: string;
  dokument: Slup | Stopa;
  sily: SilySztuki;
  /** N_max z M, M_max z N i M_min z N, obliczeniowe. Ściskanie dodatnie, moment w płaszczyźnie podciągu. */
  zestawy: ZestawSil[];
  /** Ekran oddaje układ po zmianach i wraca do stropu, z całą historią cofania. */
  powrot: { nazwa: string; wroc: (uklad: Uklad) => void };
}
export type OtworzElement = (element: DoOtwarcia) => void;

export const EKRANY: Record<'slup' | 'stopa', OtworzElement | null> = { slup: null, stopa: null };

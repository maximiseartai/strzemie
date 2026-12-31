import { create } from 'zustand';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { bezObciazenia, type KsztaltBelki, type PrzekrojBelki } from './ksztalt.ts';
import { RuchBelki, type Tryb } from './ruch.ts';

export const useKlatka = create<{ przekroje: readonly PrzekrojBelki[] | null }>(() => ({ przekroje: null }));

let ruch: RuchBelki | null = null;

let czyja: number | null = null;

let klatka = 0;

let ostatnia = 0;

const PIERWSZA_KLATKA_S = 1 / 60;

const pokaz = (): void => useKlatka.setState({ przekroje: ruch?.przekroje ?? null });

function nastepna(teraz: number): void {
  klatka = 0;
  const trwa = ruch?.krok(ostatnia === 0 ? PIERWSZA_KLATKA_S : (teraz - ostatnia) / 1000) ?? false;
  ostatnia = teraz;
  pokaz();

  if (trwa) klatka = requestAnimationFrame(nastepna);
  else ostatnia = 0;
}

function ruszaj(): void {
  pokaz();
  klatka ||= requestAnimationFrame(nastepna);
}

const trybKsztaltu = ({ pas }: KsztaltBelki, wReku: boolean): Tryb => (wReku ? 'wReku' : pas?.rodzaj === 'ucieka' ? 'ucieka' : 'swobodnie');

export function pokazKsztalt(cel: KsztaltBelki, { sesja, wReku }: { sesja: number; wReku: boolean }): void {
  if (!ruch || czyja !== sesja) ruch = new RuchBelki(bezObciazenia(cel));
  czyja = sesja;
  ruch.prowadz(cel.przekroje, trybKsztaltu(cel, wReku));

  if (mniejRuchu()) ruch.stan(cel.przekroje);
  ruszaj();
}

export function pokazOdPoczatku(cel: KsztaltBelki): void {
  if (!ruch) return;
  ruch.prowadz(cel.przekroje, 'swobodnie');
  ruch.stan(bezObciazenia(cel));
  ruch.prowadz(cel.przekroje, trybKsztaltu(cel, false));
  ruszaj();
}

export function zatrzymajKlatki(): void {
  cancelAnimationFrame(klatka);
  klatka = 0;
  ostatnia = 0;
}

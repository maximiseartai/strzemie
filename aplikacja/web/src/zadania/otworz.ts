/** Zadanie z linku. Kod strony wczytuje się dopiero wtedy, więc zwykły start programu go nie czeka. */
import { zadanieZDanych } from '@strzemie/zadania';
import { powiadom } from '../api/powiadomienia.tsx';
import { otworzWczytane } from './stan.ts';

export async function otworzZadanie(dane: unknown): Promise<void> {
  const w = zadanieZDanych(dane);
  if (w.ok) await otworzWczytane(w.zadanie, w.rozdane);
  else powiadom({ tytul: 'Nie można otworzyć zadania z linku', opis: w.powod, czas: 10_000 });
}

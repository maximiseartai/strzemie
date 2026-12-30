/** Otwiera belkę z porównania jako kopię, tak samo jak galeria przykładów, i pokazuje miejsce, którego porównanie dotyczy. */
import type { Projekt } from '@strzemie/silnik';
import { otworzPrzyklad } from '../api/zapis.ts';
import { pokazObliczenia, useWidok } from '../stan/widok.ts';

export async function otworzBelke(projekt: Projekt, sprawdzenie: string | null = null): Promise<void> {
  await otworzPrzyklad(projekt);
  if (sprawdzenie) pokazObliczenia(sprawdzenie);
  else useWidok.setState({ strona: 'belka', widok: '3d' });
}

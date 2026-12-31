import { kolejkaWatku, rozgrzejPoBryle, useWynikZWatku, type Gotowe } from '../stan/kolejka-watku.ts';
import type { Wynik, Zadanie } from './licz.ts';

export interface UmowaRoznicy {
  readonly pytanie: Zadanie;
  readonly odpowiedz: Wynik;
}

const rozpoznanie = kolejkaWatku<UmowaRoznicy>(() => new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' }));

rozgrzejPoBryle(rozpoznanie);

export const useLicz = (zadanie: Zadanie | null): Gotowe<Zadanie, Wynik> | null => useWynikZWatku(rozpoznanie, zadanie);

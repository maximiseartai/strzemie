import { kolejkaWatku, rozgrzejPoBryle, useWynikZWatku, type Gotowe } from '../stan/kolejka-watku.ts';
import type { Wynik, Zadanie } from './licz.ts';

const rozpoznanie = kolejkaWatku<Zadanie, Wynik>(() => new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' }));

rozgrzejPoBryle(rozpoznanie);

export const useLicz = (zadanie: Zadanie | null): Gotowe<Zadanie, Wynik> | null => useWynikZWatku(rozpoznanie, zadanie);

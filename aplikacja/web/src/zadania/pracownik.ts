/** Wątek zadań. Między kawałkami sprawdza, czy nie przyszło nowsze zlecenie. */
import { odpowiadajKawalkami } from '../stan/pracownik.ts';
import { licz } from './licz.ts';
import type { UmowaZadan } from './useWarianty.ts';

odpowiadajKawalkami<UmowaZadan>(licz);

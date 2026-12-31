/** Obwiednia dużej ramy poza wątkiem ekranu, żeby węzeł w ręku szedł za palcem. */
import { odpowiadaj } from '../stan/pracownik.ts';
import { policzObwiednie } from './obwiednia.ts';
import type { UmowaObwiedni } from './useWidziany.ts';

odpowiadaj<UmowaObwiedni>(({ u, stan }) => policzObwiednie(u, stan));

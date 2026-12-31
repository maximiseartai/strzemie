/** Najmniejsza stopa poza wątkiem ekranu. Szukanie trwa do pół sekundy, a rysunek ma się w tym czasie dać chwycić. */
import { dobierzStope } from '@strzemie/silnik';
import { odpowiadaj } from '../stan/pracownik.ts';
import type { UmowaDoboruStopy } from './dobor.ts';

odpowiadaj<UmowaDoboruStopy>(dobierzStope);

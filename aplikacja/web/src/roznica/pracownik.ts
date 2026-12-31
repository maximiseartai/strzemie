/** Web Worker z rozpoznaniem powodu. */
import { odpowiadaj } from '../stan/pracownik.ts';
import { policz } from './licz.ts';
import type { UmowaRoznicy } from './useLicz.ts';

odpowiadaj<UmowaRoznicy>(policz);

import { policzPoprawki } from '@strzemie/edycja/rama-po-rysach';
import { odpowiadaj } from '../stan/pracownik.ts';
import type { UmowaPoprawek } from './poprawki.ts';

odpowiadaj<UmowaPoprawek>(({ u }, liczyDalej) => policzPoprawki(u, liczyDalej));

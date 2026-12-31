import { skrotPretaStalowego, type SkrotPreta } from '@strzemie/edycja/belka-stalowa';
import { odpowiadajKawalkami } from '../stan/pracownik.ts';
import type { UmowaStali } from './stal-w-tle.ts';

const PORCJA_MS = 300;

odpowiadajKawalkami<UmowaStali>(function* ({ u, brakuje }, liczyDalej) {
  let porcja: SkrotPreta[] = [];
  let od = performance.now();

  for (const id of brakuje) {
    porcja.push([id, skrotPretaStalowego(u, id)]);
    liczyDalej();

    if (performance.now() - od < PORCJA_MS) continue;
    yield porcja;
    porcja = [];
    od = performance.now();
  }

  return porcja;
});

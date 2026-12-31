/** Najmniejsza stopa poza wątkiem ekranu. Szukanie trwa do pół sekundy, a rysunek ma się w tym czasie dać chwycić. */
import { dobierzStope, type DaneStopy, type DoborStopy } from '@strzemie/silnik';
import { zNaszegoWatku } from '../stan/watek.ts';

self.onmessage = zNaszegoWatku<DaneStopy>((stopa) => {
  const wynik: DoborStopy = dobierzStope(stopa);
  self.postMessage(wynik);
});

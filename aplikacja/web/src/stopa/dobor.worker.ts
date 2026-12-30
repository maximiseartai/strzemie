/** Najmniejsza stopa poza wątkiem ekranu. Szukanie trwa do pół sekundy, a rysunek ma się w tym czasie dać chwycić. */
import { dobierzStope, type DaneStopy, type DoborStopy } from '@strzemie/silnik';

self.onmessage = ({ data }: MessageEvent<DaneStopy>) => {
  const wynik: DoborStopy = dobierzStope(data);
  self.postMessage(wynik);
};

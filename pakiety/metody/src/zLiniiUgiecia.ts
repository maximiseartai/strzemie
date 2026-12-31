import { pochodnaWielomianu, razyStala, type Wielomian } from '@strzemie/silnik';

export interface PochodneLinii {
  ugiecie: Wielomian;
  obrot: Wielomian;
  moment: Wielomian;
  poprzeczna: Wielomian;
  obciazenie: Wielomian;
}

const WZDLUZ_BELKI = 0;

export function pochodneLinii(razyEI: Wielomian): PochodneLinii {
  const obrot = pochodnaWielomianu(razyEI, WZDLUZ_BELKI);
  const moment = razyStala(pochodnaWielomianu(obrot, WZDLUZ_BELKI), -1);
  const poprzeczna = pochodnaWielomianu(moment, WZDLUZ_BELKI);

  return { ugiecie: razyEI, obrot, moment, poprzeczna, obciazenie: razyStala(pochodnaWielomianu(poprzeczna, WZDLUZ_BELKI), -1) };
}

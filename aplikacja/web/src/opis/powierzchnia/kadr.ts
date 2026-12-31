import type { Powierzchnia } from '@strzemie/powierzchnie';
import { kadrCalosci, type Marginesy, type Okno } from '../../kamera/prawo.ts';
import { kameraKadru, rownolegle, type Czesc } from '../../kamera/rownolegla.ts';
import { katyKamery, type Kamera } from '../../kamera/rzut.ts';
import { rogiBryly } from '../../powierzchnia/przestrzen.ts';

const NAJWIECEJ_PX_NA_METR = 260;

export function kadrNaKartce(p: Pick<Powierzchnia, 'praca' | 'grubosc' | 'obrys'>, strona: Pick<Kamera, 'az' | 'el'>, kartka: Pick<Okno, 'szer' | 'wys'>, marginesy: Marginesy): Kamera {
  const punkty = rogiBryly(p);
  const katy = katyKamery(strona);
  const rzecz = rownolegle({ punkty, czesci: punkty.map((q): Czesc => [q, q]), marginesy, znacznik: null, naciagniecie: 0, najwiecejPxNaMetr: NAJWIECEJ_PX_NA_METR, najmniejszyWycinek: 1 });

  return kameraKadru(katy, kadrCalosci(rzecz, { ...kartka, lewo: 0, prawo: 0, dol: 0 }, katy, null));
}

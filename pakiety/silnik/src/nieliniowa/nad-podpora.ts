import { wytrzymaloscKrzyzulca } from '../kratownica/index.ts';
import type { Model } from '../model.ts';
import { szerokoscOparcia } from '../sgn/oparcie-przekroju.ts';
import { fcd, pl } from '../sgn/wspolne.ts';
import { scisnieteNadPodporami, type Scisniety } from '../tarcza/krzyzulec.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import type { Proba, SilyWewnetrzne } from '../wyniki.ts';

import type { Miejsce } from './proba.ts';

const wykorzystanieBetonu = (model: Model, materialy: Proba['materialy']): (n: Scisniety) => number => {
  const b = szerokoscOparcia(model.geometria);

  if (materialy === 'srednie') return ({ V, naPodporze }) => (1000 * V) / (naPodporze * b * model.beton.fcm);
  const wytrzymalosc = wytrzymaloscKrzyzulca({ fck: model.beton.fck, fcd: fcd(model) }, 'rozciagany');

  return ({ sigma }) => sigma / wytrzymalosc;
};

export function przygotujNadPodporami(model: Model, materialy: Proba['materialy']): (sily: SilyWewnetrzne) => Miejsce | null {
  const praca = PracaTarcz.belki(model);

  if (!praca) return () => null;
  const wykorzystaj = wykorzystanieBetonu(model, materialy);

  return ({ M, V }) => {
    const zmiazdzone = scisnieteNadPodporami(model, praca, { Mmin: M, Mmax: M, Vmin: V, Vmax: V }).filter((n) => n.naPodporze > 0 && wykorzystaj(n) > 1);
    const [najgorszy] = zmiazdzone.toSorted((a, b) => wykorzystaj(b) - wykorzystaj(a));

    if (!najgorszy) return null;
    const { x, id, szerokosc } = najgorszy.koniec.podpora;

    return {
      rodzaj: 'zmiazdzenie', x, ksztalt: { rodzaj: 'zmiazdzenie', x, strona: 'gora', dlugosc: szerokosc, glebokosc: szerokosc / 2 },
      opis: `Beton nad podporą ${id} się zmiażdżył, w x = ${pl(x, 2)} m. Belka jest krótka i wysoka, więc prawie całe obciążenie schodzi ukosem prosto na podporę. Szersza podpora uniosłaby więcej.`,
    };
  };
}

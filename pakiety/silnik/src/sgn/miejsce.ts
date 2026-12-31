import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { Liczba, type ZrodloLiczby } from '../liczba.ts';
import { zaokraglijX, zbudujModel, type Model } from '../model.ts';
import type { StrefaPodpory } from '../statyka/moment-podporowy.ts';

export interface Kotwica {
  readonly opis: string;
  readonly wModelu: (model: Model) => number;
  readonly dane: readonly Liczba[];
}

const blisko = (a: number, b: number): boolean => zaokraglijX(a) === zaokraglijX(b);

export const przebuduj = ({ osPodpor, calaPolka }: Model, projekt: Model['projekt']): Model => zbudujModel(projekt, { osPodpor, calaPolka });

function wObciazeniu({ projekt }: Model, x: number): Kotwica | null {
  const dane = Liczba.dane(projekt).obciazenia;

  for (const [nr, o] of projekt.obciazenia.entries()) {
    const pola = o.rodzaj === 'liniowe' ? (['x1', 'x2'] as const) : o.rodzaj === 'sila' || o.rodzaj === 'moment' ? (['x'] as const) : [];

    for (const pole of pola) {
      const zPola = ({ projekt: p }: Model): number => Number(new Map(Object.entries(p.obciazenia[nr]!)).get(pole));

      if (blisko(zPola({ projekt } as Model), x)) return { opis: `${pole === 'x' ? 'pod obciążeniem' : 'na końcu obciążenia'} „${o.nazwa}”`, wModelu: zPola, dane: liczbyW(dane[nr]!).filter((l) => l.pochodzenie.rodzaj === 'dane' && l.pochodzenie.sciezka.at(-1) === pole) };
    }
  }

  return null;
}

interface MiejsceStrefy {
  readonly slowem: string;
  readonly gdzie: (s: StrefaPodpory) => number;
}

const MIEJSCA_STREFY: readonly MiejsceStrefy[] = [
  { slowem: 'w lewym licu', gdzie: (s) => s.od },
  { slowem: 'w prawym licu', gdzie: (s) => s.do },
  { slowem: 'między lewym licem a osią', gdzie: (s) => (s.od + s.x) / 2 },
  { slowem: 'między osią a prawym licem', gdzie: (s) => (s.x + s.do) / 2 },
];

function wPodporze({ projekt, strefyPodpor }: Model, x: number): Kotwica | null {
  const nrPodpory = projekt.belka.podpory.findIndex((p) => blisko(p.x, x));

  if (nrPodpory >= 0) return { opis: `nad podporą ${projekt.belka.podpory[nrPodpory]!.id}`, wModelu: (m) => m.projekt.belka.podpory[nrPodpory]!.x, dane: [] };

  for (const [nr, strefa] of strefyPodpor.entries()) {
    const trafione = MIEJSCA_STREFY.find(({ gdzie }) => blisko(gdzie(strefa), x));

    if (!trafione) continue;
    const { slowem, gdzie } = trafione;

    return {
      opis: `${slowem} podpory ${strefa.id}`, dane: [],
      wModelu: (m) => {
        const nowa = m.strefyPodpor[nr];

        return nowa ? gdzie(nowa) : Number.NaN;
      },
    };
  }

  return null;
}

function miedzyPodporami({ belka: { podpory } }: Model['projekt'], x: number): string {
  return podpory.some((p) => p.x < x) && podpory.some((p) => p.x > x) ? 'w przęśle' : 'na wsporniku';
}

function dokladnaKotwica(model: Model, x: number): Kotwica {
  const czesc = x / model.projekt.belka.dlugosc;

  return wPodporze(model, x) ?? wObciazeniu(model, x) ?? { opis: miedzyPodporami(model.projekt, x), wModelu: (m) => czesc * m.projekt.belka.dlugosc, dane: [] };
}

export function kotwica(model: Model, x: number): Kotwica {
  const k = dokladnaKotwica(model, x);

  return { ...k, wModelu: (m) => zaokraglijX(k.wModelu(m)) };
}

export function przekrojBelki(model: Model, x: number, gdzie: Kotwica): Liczba {
  const { projekt } = model;
  const kandydaci = [...liczbyW(Liczba.dane(projekt).belka), ...gdzie.dane];

  return Liczba.zRachunku(`Przekrój ${gdzie.opis}`, x, 'm', (): readonly ZrodloLiczby[] => coZmienia(projekt, kandydaci, (p) => [gdzie.wModelu(przebuduj(model, p))]).flat());
}

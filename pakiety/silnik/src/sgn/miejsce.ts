import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { Liczba, type ZrodloLiczby } from '../liczba.ts';
import { zaokraglijX, zbudujModel, type Model } from '../model.ts';
import { przypadkiPodstawowe, type Przypadek } from '../statyka/belka.ts';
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
  for (const [nr, podpora] of projekt.belka.podpory.entries()) {
    if (blisko(podpora.x, x)) return { opis: `nad podporą ${podpora.id}`, wModelu: (m) => m.projekt.belka.podpory[nr]?.x ?? Number.NaN, dane: Liczba.dane(projekt).belka.podpory.slice(nr, nr + 1).map((p) => p.x) };
  }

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

const PRETY_SLOWEM = { dol: 'prętów dolnych', gora: 'prętów górnych', bok: 'prętów bocznych' } as const;

function naKoncuPretow({ projekt }: Model, x: number): Kotwica | null {
  const dane = Liczba.dane(projekt).zbrojenie.prety;

  for (const [nr, g] of projekt.zbrojenie.prety.entries()) {
    for (const pole of ['odX', 'doX'] as const) {
      if (blisko(g[pole], x)) return { opis: `na końcu ${PRETY_SLOWEM[g.polozenie]}`, wModelu: (m) => m.projekt.zbrojenie.prety[nr]?.[pole] ?? Number.NaN, dane: dane.slice(nr, nr + 1).map((p) => p[pole]) };
    }
  }

  return null;
}

function miedzyPodporami({ belka: { podpory } }: Model['projekt'], x: number): string {
  return podpory.some((p) => p.x < x) && podpory.some((p) => p.x > x) ? 'w przęśle' : 'na wsporniku';
}

function dokladnaKotwica(model: Model, x: number): Kotwica {
  const czesc = x / model.projekt.belka.dlugosc;

  return wPodporze(model, x) ?? wObciazeniu(model, x) ?? naKoncuPretow(model, x) ?? { opis: miedzyPodporami(model.projekt, x), wModelu: (m) => czesc * m.projekt.belka.dlugosc, dane: [] };
}

export function kotwica(model: Model, x: number): Kotwica {
  const k = dokladnaKotwica(model, x);

  return { ...k, wModelu: (m) => zaokraglijX(k.wModelu(m)) };
}

export function przypadkiPoZmianie(stary: Model, nowy: Model, przypadki: readonly Przypadek[]): readonly Przypadek[] | null {
  if (przypadki.some((p) => p.zUkladu)) return stary.x.length === nowy.x.length && stary.x.every((v, i) => v === nowy.x[i]) ? przypadki : null;
  const nowe = przypadkiPodstawowe(nowy);

  return nowe.ok ? nowe.wartosc : null;
}

export function danePrzekroju(projekt: Model['projekt']): readonly Liczba[] {
  const { przekroj, zbrojenie, materialy } = Liczba.dane(projekt);

  return [...liczbyW(przekroj), ...liczbyW(zbrojenie), ...liczbyW({ kruszywo: materialy.kruszywo })];
}

export function stacjaW({ x }: Pick<Model, 'x'>, miejsce: number, zPrawej: boolean): number {
  const dokladna = zPrawej ? x.lastIndexOf(miejsce) : x.indexOf(miejsce);

  return dokladna >= 0 ? dokladna : x.reduce((najblizsza, v, i) => (Math.abs(v - miejsce) < Math.abs((x[najblizsza] ?? Infinity) - miejsce) ? i : najblizsza), 0);
}

export const jestZPrawej = ({ x }: Pick<Model, 'x'>, stacja: number): boolean => stacja > 0 && x[stacja - 1] === x[stacja];

export function przekrojBelki(model: Model, x: number, gdzie: Kotwica): Liczba {
  const { projekt } = model;
  const kandydaci = [...liczbyW(Liczba.dane(projekt).belka), ...gdzie.dane];

  return Liczba.prostoZDanych(`Przekrój ${gdzie.opis}`, x, 'm', (): readonly ZrodloLiczby[] => {
    const znalezione = coZmienia(projekt, kandydaci, (p) => [gdzie.wModelu(przebuduj(model, p))]).flat();

    return znalezione.length > 0 ? znalezione : gdzie.dane;
  });
}

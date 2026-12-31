import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { obciazeniaOd, type ObciazenieOd, type Przyczyna } from '@strzemie/metody';
import { odmiana } from '../dane/opisy.ts';
import type { RuchPodpory } from './zadania.ts';

export interface PoleObciazenia {
  readonly klucz: string;
  readonly nazwa: string;
  readonly jednostka: string;
  readonly wartosc: number;
  readonly zmien: (wartosc: number) => ObciazenieUkladu;
}

type PolaObciazenia = readonly [PoleObciazenia, ...PoleObciazenia[]];

export const BRAK = 'brak';

function gdzie(o: ObciazenieUkladu, uklad: Uklad): string {
  if (!('prety' in o)) return `w ${o.wezel}`;

  if (o.prety.length === 1) return `na ${o.prety[0]}`;

  return o.prety.length === uklad.prety.length ? 'na całości' : `od ${o.prety[0]} do ${o.prety.at(-1)}`;
}

export function polaObciazenia(o: ObciazenieOd<'sily' | 'temperatura'>, uklad: Uklad): PolaObciazenia {
  const miejsce = gdzie(o, uklad);
  const pole = (klucz: string, nazwa: string, wartosc: number, jednostka: string, zmien: PoleObciazenia['zmien']): PoleObciazenia => ({ klucz: `${o.id}-${klucz}`, nazwa: `${nazwa} ${miejsce}`, jednostka, wartosc, zmien });

  switch (o.rodzaj) {
    case 'sila':
    case 'silaWezla':
      return [pole('P', o.nazwa || 'Siła', o.P, 'kN', (P) => ({ ...o, P }))];
    case 'moment':
    case 'momentWezla':
      return [pole('M', o.nazwa || 'Moment', o.M, 'kNm', (M) => ({ ...o, M }))];
    case 'liniowe':
      return o.q1 === o.q2
        ? [pole('q1', o.nazwa || 'Obciążenie', o.q1, 'kN/m', (q) => ({ ...o, q1: q, q2: q }))]
        : [pole('q1', 'Początek obciążenia', o.q1, 'kN/m', (q1) => ({ ...o, q1 })), pole('q2', 'Koniec obciążenia', o.q2, 'kN/m', (q2) => ({ ...o, q2 }))];
    case 'skrecajacy':
      return [pole('T', o.nazwa || 'Moment skręcający', o.T, 'kNm', (T) => ({ ...o, T }))];
    case 'skrecajace_liniowe':
      return [pole('t1', 'Początek skręcania', o.t1, 'kNm/m', (t1) => ({ ...o, t1 })), pole('t2', 'Koniec skręcania', o.t2, 'kNm/m', (t2) => ({ ...o, t2 }))];
    case 'pojazd':
      return [
        pole('x', 'Położenie pierwszej osi', o.x, 'm', (x) => ({ ...o, x })),
        ...o.osie.map(({ P }, i) => pole(`os-${i}`, `Oś ${i + 1}`, P, 'kN', (nowe) => ({ ...o, osie: o.osie.map((q, k) => (k === i ? { ...q, P: nowe } : q)) }))),
      ];
    case 'temperatura':
      return [
        pole('roznica', 'Góra minus dół', o.roznica, '°C', (roznica) => ({ ...o, roznica })),
        pole('rownomierna', 'Ogrzanie', o.rownomierna ?? 0, '°C', (rownomierna) => ({ ...o, rownomierna })),
        ...(o.roznicaBok ? [pole('roznicaBok', 'Przód minus tył', o.roznicaBok, '°C', (roznicaBok) => ({ ...o, roznicaBok }))] : []),
      ];
    default:
      return o satisfies never;
  }
}

export function streszczenieObciazen(uklad: Uklad, przyczyna: Przyczyna): string {
  const obciazenia = obciazeniaOd(uklad, przyczyna);

  if (obciazenia.length === 0) return BRAK;

  if (przyczyna !== 'temperatura') return String(obciazenia.length);
  const ogrzane = new Set(obciazenia.flatMap((o) => ('prety' in o ? o.prety : []))).size;

  return `${ogrzane} ${odmiana(ogrzane, 'pręt', 'pręty', 'prętów')}`;
}

export function ruchPodporyZadania(uklad: Uklad, wezel: string): RuchPodpory {
  const osiadania = obciazeniaOd(uklad, 'osiadanie').filter((o) => o.wezel === wezel);
  const suma = (ruch: keyof RuchPodpory) => osiadania.reduce((s, o) => s + (o.ruch[ruch] ?? 0), 0);

  return { x: suma('x'), y: suma('y'), wokolZ: suma('wokolZ') };
}

import type { ObciazenieUkladu } from '@strzemie/uklady';
import { odmiana } from '../dane/opisy.ts';
import { liczba, zJednostka, type Wielkosc } from '../format.ts';
import { ruchyOsiadania } from '@strzemie/edycja/osiadanie';
import { slowemTemperatura } from '@strzemie/edycja/wymuszenia';

const NAJMNIEJSZA_ROZNICA = 1e-9;

const odDo = (a: number, b: number, w: Wielkosc): string => (Math.abs(a - b) < NAJMNIEJSZA_ROZNICA ? zJednostka(a, w) : `${liczba(a, w)} do ${zJednostka(b, w)}`);

export function slowemWartosc(o: ObciazenieUkladu): string {
  switch (o.rodzaj) {
    case 'sila':
    case 'silaWezla': return zJednostka(o.P, 'sila');
    case 'moment':
    case 'momentWezla': return zJednostka(o.M, 'moment');
    case 'liniowe': return odDo(o.q1, o.q2, 'liniowe');
    case 'skrecajacy': return zJednostka(o.T, 'moment');
    case 'skrecajace_liniowe': return `${odDo(o.t1, o.t2, 'moment')}/m`;
    case 'pojazd': return `${o.osie.length} ${odmiana(o.osie.length, 'oś', 'osie', 'osi')}, razem ${zJednostka(o.osie.reduce((s, os) => s + os.P, 0), 'sila')}`;
    case 'temperatura': return slowemTemperatura(o);
    case 'osiadanie': return ruchyOsiadania(o, {}).map((r) => r.slowem).join(', ') || '0\u202fmm';
    default: return o satisfies never;
  }
}

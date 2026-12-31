import { miejscaDlaCyfr } from '@strzemie/silnik/zapis';
import { CYFR, NAJWIECEJ_MIEJSC, type Liczba, type Miejsce, type RodzajElementu } from './slad.ts';
import type { Zdanie } from './zdanie.ts';

export type Kierunek = 'rosnie' | 'maleje' | 'bezZmian';

export type Odpowiedz =
  | { readonly rodzaj: 'liczba'; readonly co: Zdanie; readonly wlasciwa: Liczba }
  | { readonly rodzaj: 'zmiana'; readonly co: Zdanie; readonly przed: Liczba; readonly po: Liczba }
  | { readonly rodzaj: 'znak'; readonly decyduje: Liczba; readonly dodatnia: Zdanie; readonly ujemna: Zdanie }
  | { readonly rodzaj: 'porownanie'; readonly lewa: Liczba; readonly prawa: Liczba; readonly coLewa: Zdanie; readonly coPrawa: Zdanie; readonly wieksza: Zdanie; readonly nieWieksza: Zdanie }
  | { readonly rodzaj: 'najwieksza'; readonly co: Zdanie; readonly przed: Liczba | null; readonly opcje: readonly { readonly nazwa: Zdanie; readonly ile: Liczba }[] }
  | { readonly rodzaj: 'skad'; readonly wlasciwa: Liczba; readonly inne: readonly Liczba[] };

export interface Pytanie {
  readonly id: string;
  readonly element: RodzajElementu;
  readonly coGdy: boolean;
  readonly tresc: Zdanie;
  readonly odpowiedz: Odpowiedz;
  readonly krok: Liczba;
}

export type OdpowiedzStudenta = { readonly rodzaj: 'liczba'; readonly wartosc: number } | { readonly rodzaj: 'wybor'; readonly nr: number };

export interface Ocena {
  readonly wynik: 'dobrze' | 'blisko' | 'zle' | 'innyRodzaj';
  readonly odpowiedz: string;
  readonly dlaczego: string;
  readonly miejsce: Miejsce;
  readonly zrodlo: string;
}

const TAK_SAMO = 0.005;

const DOBRZE = 0.03;

const BLISKO = 0.1;

export function kierunek(przed: Liczba, po: Liczba): Kierunek {
  const skala = Math.max(Math.abs(przed.wartosc), Math.abs(po.wartosc));
  const zmiana = Math.abs(po.wartosc) - Math.abs(przed.wartosc);

  if (Math.abs(zmiana) <= TAK_SAMO * skala) return 'bezZmian';

  return zmiana > 0 ? 'rosnie' : 'maleje';
}

const KIERUNKI = ['rosnie', 'maleje', 'bezZmian'] as const satisfies readonly Kierunek[];

const KIERUNEK_SLOWNIE = { rosnie: 'Rośnie', maleje: 'Maleje', bezZmian: 'Prawie się nie zmienia' } as const satisfies Record<Kierunek, string>;

const zWielkiej = (tekst: string): string => `${tekst.charAt(0).toUpperCase()}${tekst.slice(1)}`;

export function opcje(o: Odpowiedz): readonly string[] {
  switch (o.rodzaj) {
    case 'liczba': return [];
    case 'zmiana': return KIERUNKI.map((k) => KIERUNEK_SLOWNIE[k]);
    case 'znak': return [o.dodatnia.tekst, o.ujemna.tekst];
    case 'porownanie': return [o.wieksza.tekst, o.nieWieksza.tekst];
    case 'najwieksza': return o.opcje.map((q) => q.nazwa.tekst);
    case 'skad': return [o.wlasciwa, ...o.inne].map((l) => l.nazwa).toSorted((a, b) => a.localeCompare(b, 'pl'));
    default: return o satisfies never;
  }
}

export function wlasciwyNr(o: Exclude<Odpowiedz, { rodzaj: 'liczba' }>): number {
  switch (o.rodzaj) {
    case 'zmiana': return KIERUNKI.indexOf(kierunek(o.przed, o.po));
    case 'znak': return o.decyduje.wartosc >= 0 ? 0 : 1;
    case 'porownanie': return o.lewa.wartosc > o.prawa.wartosc ? 0 : 1;
    case 'najwieksza': return o.opcje.reduce((naj, q, i) => (Math.abs(q.ile.wartosc) > Math.abs(o.opcje[naj]!.ile.wartosc) ? i : naj), 0);
    case 'skad': return opcje(o).indexOf(o.wlasciwa.nazwa);
    default: return o satisfies never;
  }
}

const miejscaPorownania = (a: Liczba, b: Liczba): number => Math.max(...[a, b].map((l) => miejscaDlaCyfr(l.wartosc, CYFR, NAJWIECEJ_MIEJSC)));

export function odpowiedzSlownie(o: Odpowiedz): string {
  switch (o.rodzaj) {
    case 'liczba': return `${zWielkiej(o.co.tekst)}: ${o.wlasciwa.tekst}.`;
    case 'zmiana': {
      const k = kierunek(o.przed, o.po);

      return k === 'bezZmian' ? `${zWielkiej(o.co.tekst)} prawie się nie zmienia: ${o.przed.tekst} i ${o.po.tekst}.` : `${zWielkiej(o.co.tekst)} ${k === 'rosnie' ? 'rośnie' : 'maleje'} z ${o.przed.tekst} do ${o.po.tekst}.`;
    }

    case 'znak': return `${opcje(o)[wlasciwyNr(o)]!}. Moment to ${o.decyduje.tekst}.`;
    case 'porownanie': {
      const miejsca = miejscaPorownania(o.lewa, o.prawa);

      return `${opcje(o)[wlasciwyNr(o)]!}: ${o.coLewa.tekst} ${o.lewa.zMiejscami(miejsca)}, ${o.coPrawa.tekst} ${o.prawa.zMiejscami(miejsca)}.`;
    }

    case 'najwieksza': return `${opcje(o)[wlasciwyNr(o)]!}. ${zWielkiej(o.co.tekst)}: ${o.przed ? `teraz ${o.przed.tekst}, ` : ''}${o.opcje.map((q) => `${q.nazwa.tekst} ${o.przed && kierunek(o.przed, q.ile) === 'bezZmian' ? 'prawie bez zmian' : q.ile.tekst}`).join(', ')}.`;
    case 'skad': return `${o.wlasciwa.tekst} to ${o.wlasciwa.nazwa.toLowerCase()}.`;
    default: return o satisfies never;
  }
}

export function ocen({ odpowiedz: o, krok }: Pytanie, studenta: OdpowiedzStudenta): Ocena {
  const wspolne = { odpowiedz: odpowiedzSlownie(o), dlaczego: krok.opis, miejsce: krok.miejsce, zrodlo: krok.zrodlo };

  if (o.rodzaj === 'liczba') {
    if (studenta.rodzaj !== 'liczba') return { ...wspolne, wynik: 'innyRodzaj' };
    const roznica = Math.abs(Math.abs(studenta.wartosc) - Math.abs(o.wlasciwa.wartosc)) / Math.max(Math.abs(o.wlasciwa.wartosc), Number.EPSILON);

    return { ...wspolne, wynik: roznica <= DOBRZE ? 'dobrze' : roznica <= BLISKO ? 'blisko' : 'zle' };
  }

  if (studenta.rodzaj !== 'wybor') return { ...wspolne, wynik: 'innyRodzaj' };

  return { ...wspolne, wynik: studenta.nr === wlasciwyNr(o) ? 'dobrze' : 'zle' };
}

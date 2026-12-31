import { miejscaDlaCyfr, zapisKrotko } from '@strzemie/silnik/zapis';
import type { Uklad } from '@strzemie/uklady';
import { CYFR, NAJWIECEJ_MIEJSC, type LiczbaZMiejscem, type LiczbaZWzorem, type Miejsce, type RodzajElementu } from './slad.ts';
import type { Zdanie } from './zdanie.ts';

export type Kierunek = 'rosnie' | 'maleje' | 'bezZmian';

export type Odpowiedz =
  | { readonly rodzaj: 'liczba'; readonly co: Zdanie; readonly wlasciwa: LiczbaZMiejscem }
  | { readonly rodzaj: 'zmiana'; readonly co: Zdanie; readonly przed: LiczbaZMiejscem; readonly po: LiczbaZMiejscem }
  | { readonly rodzaj: 'znak'; readonly decyduje: LiczbaZMiejscem; readonly dodatnia: Zdanie; readonly ujemna: Zdanie }
  | { readonly rodzaj: 'porownanie'; readonly lewa: LiczbaZMiejscem; readonly prawa: LiczbaZMiejscem; readonly coLewa: Zdanie; readonly coPrawa: Zdanie; readonly wieksza: Zdanie; readonly nieWieksza: Zdanie }
  | { readonly rodzaj: 'najwieksza'; readonly co: Zdanie; readonly przed: LiczbaZMiejscem | null; readonly opcje: readonly { readonly nazwa: Zdanie; readonly ile: LiczbaZMiejscem }[] }
  | { readonly rodzaj: 'skad'; readonly wlasciwa: LiczbaZMiejscem; readonly inne: readonly LiczbaZMiejscem[] };

export type WidokZmiany = 'przekrojRygla' | 'rygielZBoku' | 'przekrojSlupa' | 'rama' | 'stopa';

export type Skladnik = readonly [teraz: LiczbaZWzorem, ...warianty: LiczbaZWzorem[]];

export interface Zmiana {
  readonly powod: Zdanie;
  readonly skladniki: readonly [Skladnik, ...Skladnik[]];
  readonly widok: WidokZmiany;
  readonly przed: Uklad;
  readonly warianty: readonly { readonly nazwa: Zdanie; readonly u: Uklad }[];
}

export interface Pytanie {
  readonly id: string;
  readonly element: RodzajElementu;
  readonly rozumienie: boolean;
  readonly cwiczenie: 'cienszePrety' | null;
  readonly zmiana: Zmiana | null;
  readonly tresc: Zdanie;
  readonly odpowiedz: Odpowiedz;
  readonly krok: LiczbaZMiejscem;
}

export type OdpowiedzStudenta = { readonly rodzaj: 'nieWiem' } | { readonly rodzaj: 'liczba'; readonly wartosc: number } | { readonly rodzaj: 'wybor'; readonly nr: number };

export interface Ocena {
  readonly wynik: 'dobrze' | 'blisko' | 'zle' | 'nieWiem';
  readonly odpowiedz: string;
  readonly naStyku: string | null;
  readonly dlaczego: string;
  readonly miejsce: Miejsce;
  readonly zrodlo: string;
}

const TAK_SAMO = 0.005;

const DOBRZE = 0.03;

const BLISKO = 0.1;

export function kierunek(przed: LiczbaZMiejscem, po: LiczbaZMiejscem): Kierunek {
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
    case 'najwieksza': return o.opcje.map((q) => zWielkiej(q.nazwa.tekst));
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

const miejscaPorownania = (a: LiczbaZMiejscem, b: LiczbaZMiejscem): number => Math.max(...[a, b].map((l) => miejscaDlaCyfr(l.wartosc, CYFR, NAJWIECEJ_MIEJSC)));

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

export function liczbyZmiany({ odpowiedz: o }: Pytanie): readonly (LiczbaZMiejscem | null)[] {
  if (o.rodzaj === 'zmiana') return [o.przed, o.po];

  return o.rodzaj === 'najwieksza' ? [o.przed, ...o.opcje.map((q) => q.ile)] : [];
}

export function skladnik(...liczby: readonly (LiczbaZWzorem | null | undefined)[]): Skladnik | null {
  const [teraz, ...warianty] = liczby.flatMap((l) => l ?? []);

  return teraz && 1 + warianty.length === liczby.length ? [teraz, ...warianty] : null;
}

const NA_STYKU = 0.03;

const NA_PROCENTY = 100;

const roznica = (a: LiczbaZMiejscem, b: LiczbaZMiejscem): number => Math.abs(Math.abs(a.wartosc) - Math.abs(b.wartosc)) / Math.max(Math.abs(a.wartosc), Math.abs(b.wartosc), Number.EPSILON);

function naStyku(o: Odpowiedz): string | null {
  if (o.rodzaj !== 'porownanie') return null;
  const ile = roznica(o.lewa, o.prawa);

  return ile < NA_STYKU ? `To jest na styku: różnica wynosi ${zapisKrotko(ile * NA_PROCENTY, 1)}%.` : null;
}

export function jestJednoznaczne({ odpowiedz: o }: Pytanie): boolean {
  if (o.rodzaj === 'zmiana') {
    const ile = roznica(o.przed, o.po);

    return ile <= TAK_SAMO || ile >= NA_STYKU;
  }

  if (o.rodzaj !== 'najwieksza') return true;
  const najlepsza = o.opcje[wlasciwyNr(o)]!;

  return o.opcje.every((q) => q === najlepsza || roznica(q.ile, najlepsza.ile) >= NA_STYKU);
}

export function ocen({ odpowiedz: o, krok, zmiana }: Pytanie, studenta: OdpowiedzStudenta): Ocena {
  const wspolne = { naStyku: naStyku(o), odpowiedz: odpowiedzSlownie(o), dlaczego: zmiana?.powod.tekst ?? krok.opis, miejsce: o.rodzaj === 'zmiana' ? o.przed.miejsce : krok.miejsce, zrodlo: krok.zrodlo };

  if (o.rodzaj === 'liczba') {
    if (studenta.rodzaj !== 'liczba') return { ...wspolne, wynik: 'nieWiem' };
    const blad = Math.abs(Math.abs(studenta.wartosc) - Math.abs(o.wlasciwa.wartosc)) / Math.max(Math.abs(o.wlasciwa.wartosc), Number.EPSILON);

    return { ...wspolne, wynik: blad <= DOBRZE ? 'dobrze' : blad <= BLISKO ? 'blisko' : 'zle' };
  }

  if (studenta.rodzaj !== 'wybor') return { ...wspolne, wynik: 'nieWiem' };

  return { ...wspolne, wynik: studenta.nr === wlasciwyNr(o) ? 'dobrze' : 'zle' };
}

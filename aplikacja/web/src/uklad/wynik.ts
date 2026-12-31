/** Co konstrukcja robi pod obciążeniem. Liczy się przy każdej zmianie rysunku, więc wynik zależy tylko od dokumentu i jest zapamiętany razem z nim. */
import type { Uwaga } from '@strzemie/silnik';
import {
  ostrzezenia, skrajne, stanTeraz, type Policzony, type Stan, type Uklad, type UkladZmienny,
} from '@strzemie/uklady';
import { policzonyRaz } from '@strzemie/edycja/policzony-raz';
import { wartoscObciazenia } from '@strzemie/edycja/uklad';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import type { Obwiednie, Wielkosc } from './obwiednia.ts';
import { maPodpory, wymiar } from '@strzemie/edycja/podpory';
import { jestPusty } from '@strzemie/edycja/schematy';
import { coWidac, rysowanie, type Pokaz } from './stan.ts';

export interface Najwieksza {
  wartosc: number;
  /** Id pręta. */
  pret: string;
}
export type { Wielkosc } from './obwiednia.ts';

export type WynikRamy =
  | { stan: 'pusto' | 'bezPodpor' }
  | { stan: 'nieStoi'; mechanizm: UkladZmienny }
  | { stan: 'blad'; tresc: string }
  | { stan: 'bezObciazen' | 'gotowe'; policzony: Policzony; uwagi: Uwaga[]; teraz: Stan; naj: Record<Wielkosc, Najwieksza>; /** Największe przesunięcie, mm. */ ruch: number; /** Gdy widać obwiednię. Nie jest jednym stanem, więc nie ma odkształcenia. */ obwiednia?: Obwiednie };

export interface NieudanaObwiednia {
  readonly powod: PowodPorazki;
}

export type Widziany = WynikRamy | { stan: 'liczyObwiednie' } | (NieudanaObwiednia & { stan: 'obwiedniaNieudana' });

export type Obliczona = Extract<WynikRamy, { policzony: Policzony }>;
export const jestObliczona = (w: Widziany): w is Obliczona => 'policzony' in w;

const pamiec = new WeakMap<Uklad, WynikRamy>();
export function wynikRamy(u: Uklad): WynikRamy {
  let w = pamiec.get(u);
  if (!w) pamiec.set(u, (w = policz(u)));
  return w;
}

function policz(u: Uklad): WynikRamy {
  if (u.prety.length === 0) return { stan: 'pusto' };
  if (!maPodpory(u)) return { stan: 'bezPodpor' };
  const wynik = policzonyRaz(u);
  if (!wynik.ok) return wynik.mechanizm ? { stan: 'nieStoi', mechanizm: wynik.mechanizm } : { stan: 'blad', tresc: wynik.uwagi.map((q) => q.tresc).join(' ') };
  const obciazona = u.przypadki.some((p) => p.ciezarWlasny) || u.obciazenia.some((o) => wartoscObciazenia(o) !== 0 || o.rodzaj === 'osiadanie' || o.rodzaj === 'temperatura' || o.rodzaj === 'pojazd');
  return zeStanem(u, wynik, stanTeraz(wynik), obciazona ? 'gotowe' : 'bezObciazen');
}

export function zeStanem(u: Uklad, policzony: Policzony, teraz: Stan, stan: Obliczona['stan']): Obliczona {
  const najwieksza = (wielkosci: readonly ('M' | 'Mbok' | 'V' | 'Vbok' | 'N')[]): Najwieksza => u.prety.reduce<Najwieksza>((naj, p, nr) => {
    for (const w of wielkosci) {
      const { min, max } = skrajne(policzony, teraz, nr, w);
      // Siła podłużna zachowuje znak, bo ściskanie i rozciąganie to co innego.
      const v = Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min.wartosc : max.wartosc;
      if (Math.abs(v) > Math.abs(naj.wartosc) * (1 + 1e-9)) naj = { wartosc: w === 'N' ? v : Math.abs(v), pret: p.id };
    }
    return naj;
  }, { wartosc: 0, pret: u.prety[0]!.id });
  let ruch = 0;
  u.prety.forEach((_, nr) => { for (const w of ['w', 'wbok', 'u'] as const) { const { min, max } = skrajne(policzony, teraz, nr, w); ruch = Math.max(ruch, -min.wartosc, max.wartosc); } });
  return { stan, policzony, uwagi: ostrzezenia(policzony), teraz, naj: { M: najwieksza(['M', 'Mbok']), V: najwieksza(['V', 'Vbok']), N: najwieksza(['N']) }, ruch: 1000 * ruch };
}

const zeSchematu = new WeakMap<Obliczona, Map<string, Obliczona>>();
const zObwiedni = new WeakMap<Obwiednie, Obliczona>();
/** Ta sama konstrukcja z tym, co ktoś wybrał z listy: z jednym schematem albo z obwiednią. */
export function widziany(u: Uklad, w: WynikRamy, co: Pokaz, o: Obwiednie | NieudanaObwiednia | 'liczy' | null): Widziany {
  if (!jestObliczona(w) || co === 'razem') return w;
  if (co === 'obwiednia') {
    if (w.stan === 'bezObciazen') return w;

    if (o === 'liczy') return { stan: 'liczyObwiednie' };

    if (o === null || 'powod' in o) return { stan: 'obwiedniaNieudana', powod: o?.powod ?? 'awaria' };
    let z = zObwiedni.get(o);
    if (!z) {
      const naj = (q: Wielkosc): Najwieksza => o.skrajne.reduce<Najwieksza>((a, s, nr) => {
        const v = Math.abs(s[q].min) > Math.abs(s[q].max) ? s[q].min : s[q].max;
        return Math.abs(v) > Math.abs(a.wartosc) * (1 + 1e-9) ? { wartosc: q === 'N' ? v : Math.abs(v), pret: u.prety[nr]!.id } : a;
      }, { wartosc: 0, pret: u.prety[0]!.id });
      zObwiedni.set(o, (z = { ...w, obwiednia: o, naj: { M: naj('M'), V: naj('V'), N: naj('N') }, ruch: 0 }));
    }
    return z;
  }
  let wedlug = zeSchematu.get(w);
  if (!wedlug) zeSchematu.set(w, (wedlug = new Map<string, Obliczona>()));
  let z = wedlug.get(co.schemat);
  if (!z) {
    const nr = u.przypadki.findIndex((p) => p.id === co.schemat);
    wedlug.set(co.schemat, (z = zeStanem(u, w.policzony, w.policzony.stany[nr]!, jestPusty(u, u.przypadki[nr]!) ? 'bezObciazen' : 'gotowe')));
  }
  return z;
}

const rysunki = new WeakMap<Uklad, Map<string, Uklad>>();
/** Dokument z tymi obciążeniami, które widać. Rysunek, kadr i trafianie palcem muszą pytać o ten sam. */
export function naRysunku(u: Uklad, co: Pokaz): Uklad {
  if (co === 'razem') return u;
  // Obwiednia ma w sobie wszystkie schematy, a narysowane naraz niczego by nie mówiły.
  const schemat = co === 'obwiednia' ? '' : co.schemat;
  let wedlug = rysunki.get(u);
  if (!wedlug) rysunki.set(u, (wedlug = new Map<string, Uklad>()));
  let r = wedlug.get(schemat);
  if (!r) wedlug.set(schemat, (r = { ...u, obciazenia: u.obciazenia.filter((o) => o.przypadek === schemat) }));
  return r;
}

/** To samo dla gestów i kamery, które pytają poza Reactem. */
export const widoczny = (u: Uklad): Uklad => naRysunku(u, coWidac(u, rysowanie().pokaz));

/** Największe ugięcie na obrazie jest taką częścią konstrukcji. */
const NA_OBRAZIE = 0.035;
/** Powiększenie z szeregu 1, 2, 5, 10 i tak dalej. */
export function powiekszenie(u: Uklad, w: Widziany): number {
  if (!jestObliczona(w) || w.ruch < 1e-6) return 1;
  const chce = (NA_OBRAZIE * wymiar(u) * 1000) / w.ruch;
  const rzad = 10 ** Math.floor(Math.log10(Math.max(chce, 1)));
  return Math.min(Math.max(1, ...[1, 2, 5].map((k) => k * rzad).filter((k) => k <= chce)), 100_000);
}
/** Wychylenie konstrukcji, która się nie trzyma. */
export const WYCHYLENIE = 0.045;

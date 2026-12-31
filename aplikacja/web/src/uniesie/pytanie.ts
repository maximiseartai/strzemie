/** Pytanie zadane zwykłymi słowami zamienione na pytanie do silnika. */
import type { Niewiadoma, Pochodzenie, Projekt, Pytanie } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';

export type Miejsce = 'belka' | 'strop' | 'punkt';
export type Kategoria = NonNullable<Extract<Pochodzenie, { rodzaj: 'uzytkowe' }>['kategoria']>;

export interface Odcinek {
  od: number;
  do: number;
}

/** null = użytkownik tego nie zmienił, więc wartość wynika z belki. */
export interface StanPytania {
  co: Pochodzenie['rodzaj'];
  miejsce: Miejsce | null;
  /** Pas stropu, z którego belka zbiera obciążenie, m. */
  szerokosc: number | null;
  /** Miejsce obciążenia skupionego, m. */
  x: number | null;
  odcinek: Odcinek | null;
  /** Odsunięcie od osi belki, mm. */
  mimosrod: number;
  kategoria: Kategoria | null;
  /** Czy belka ma też nie wygiąć się i nie popękać za bardzo. */
  zUgieciem: boolean;
  /** Belka już stoi, więc nie wszystko o niej wiadomo. */
  stoi: boolean;
  niewiadome: readonly Niewiadoma[];
}

export const POCZATEK: StanPytania = {
  co: 'uzytkowe', miejsce: null, szerokosc: null, x: null, odcinek: null, mimosrod: 0, kategoria: null, zUgieciem: false, stoi: false, niewiadome: [],
};

/** Krótszy koniec za podporą to oparcie, a nie balkon, m. */
const NAJKROTSZY_BALKON = 0.5;

/** Najdłuższy koniec belki, którego nic nie podpiera. */
export function balkon({ belka: { dlugosc, podpory } }: Projekt): Odcinek | null {
  const x = podpory.map((p) => p.x);
  const konce = [{ od: 0, do: Math.min(...x) }, { od: Math.max(...x), do: dlugosc }].filter((k) => k.do - k.od >= NAJKROTSZY_BALKON);
  return konce.sort((a, b) => b.do - b.od - (a.do - a.od))[0] ?? null;
}

/** Płaski przekrój to pas płyty, który niesie tylko to, co na nim stoi. */
export const jestPasemPlyty = ({ przekroj: p }: Projekt): boolean => p.ksztalt === 'prostokat' && p.b >= 2 * p.h;

export const miejsce = (s: StanPytania, p: Projekt): Miejsce => s.miejsce ?? (jestPasemPlyty(p) ? 'strop' : 'belka');

export const szerokosc = (s: StanPytania, p: Projekt): number | null =>
  s.szerokosc ?? (p.przekroj.ksztalt === 'prostokat' && jestPasemPlyty(p) ? p.przekroj.b / 1000 : null);

/** Bez wyboru siła stoi tam, gdzie zwykle szkodzi najbardziej: na końcu balkonu albo w środku najdłuższego przęsła. */
export function polozenie(s: StanPytania, p: Projekt): number {
  const { dlugosc: L, podpory } = p.belka;
  if (s.x !== null) return Math.min(s.x, L);
  const wolny = balkon(p);
  if (wolny) return wolny.od === 0 && wymagane(podpory[0], 'podpora').x > 0 ? 0 : wolny.do;
  const x = podpory.map((q) => q.x).sort((a, b) => a - b);
  const przesla = x.slice(1).map((b, i) => ({ od: wymagane(x[i], 'wartość'), do: b }));
  const { od, do: dokad } = przesla.reduce((a, b) => (b.do - b.od > a.do - a.od ? b : a), { od: 0, do: przesla.length > 0 ? 0 : L });
  return Math.round(50 * (od + dokad)) / 100;
}

/** Na balkonie obciążenie leży tylko na balkonie, a gdzie indziej na całej belce. */
export function odcinek(s: StanPytania, p: Projekt): Odcinek {
  const L = p.belka.dlugosc;
  const caly = { od: 0, do: L };
  if (s.odcinek) return s.odcinek.od < Math.min(s.odcinek.do, L) ? { od: s.odcinek.od, do: Math.min(s.odcinek.do, L) } : caly;
  return (miejsce(s, p) === 'strop' && balkon(p)) || caly;
}

/** null = brakuje szerokości pasa, bez której kN/m² nic nie znaczą. */
export function zlozPytanie(s: StanPytania, p: Projekt): Omit<Pytanie, 'warunki'> | null {
  const pochodzenie: Pochodzenie = s.co === 'uzytkowe' ? { rodzaj: 'uzytkowe', ...(s.kategoria ? { kategoria: s.kategoria } : {}) } : { rodzaj: s.co };
  const { mimosrod } = s;
  const gdzie = miejsce(s, p);
  if (gdzie === 'punkt') return { obciazenie: { rodzaj: 'sila', x: polozenie(s, p), mimosrod }, pochodzenie };
  const { od, do: dokad } = odcinek(s, p);
  if (gdzie === 'belka') return { obciazenie: { rodzaj: 'liniowe', odX: od, doX: dokad, mimosrod }, pochodzenie };
  const pas = szerokosc(s, p);
  return pas ? { obciazenie: { rodzaj: 'powierzchniowe', szerokosc: pas, odX: od, doX: dokad, mimosrod }, pochodzenie } : null;
}

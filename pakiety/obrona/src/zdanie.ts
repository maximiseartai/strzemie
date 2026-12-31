import type { KlasaBetonu, Projekt } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { nazwaPreta, pret } from '@strzemie/edycja/uklad';
import { LiczbaZMiejscem, liczbaSlownie } from './slad.ts';

type Cyfra = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

export type BezCyfr<S> = S extends string ? (string extends S ? never : S extends `${string}${Cyfra}${string}` ? never : S) : S;

export interface Zmieniony {
  readonly nowa: Zadana;
  readonly u: Uklad;
}

export class Zadana {
  readonly #tekst: string;

  private constructor(tekst: string) { this.#tekst = tekst; }

  static liczba(wartosc: number, jednostka: string, zmien: (v: number) => Uklad): Zmieniony {
    return { nowa: new Zadana(liczbaSlownie(wartosc, jednostka)), u: zmien(wartosc) };
  }

  static prety<P extends Prety>(prety: P, zmien: (p: P) => Uklad): Zmieniony {
    return { nowa: new Zadana(pretySlownie(prety)), u: zmien(prety) };
  }

  static beton(klasa: KlasaBetonu, zmien: (k: KlasaBetonu) => Uklad): Zmieniony {
    return { nowa: new Zadana(klasa), u: zmien(klasa) };
  }

  get tekst(): string { return this.#tekst; }
}

type Prety = Pick<Projekt['zbrojenie']['prety'][number], 'liczba' | 'srednica'>;

const pretySlownie = ({ liczba, srednica }: Prety): string => `${liczba}⌀${srednica}`;

export class Nazwa {
  readonly #tekst: string;

  private constructor(tekst: string) { this.#tekst = tekst; }

  static preta(u: Uklad, id: string): Nazwa { return new Nazwa(nazwaPreta(u, pret(u, id)).replace(/^\S+ /, '')); }

  static wezla(u: Uklad, id: string): Nazwa { return new Nazwa(u.wezly.find((w) => w.id === id)!.id); }

  static pretowBelki({ zbrojenie: { prety } }: Pick<Projekt, 'zbrojenie'>, idGrupy: string): Nazwa { return new Nazwa(pretySlownie(prety.find((g) => g.id === idGrupy)!)); }

  get tekst(): string { return this.#tekst; }
}

export type Wartosc = LiczbaZMiejscem | Zadana | Nazwa;

const jestWartoscia = (c: string | Wartosc): c is Wartosc => c instanceof LiczbaZMiejscem || c instanceof Zadana || c instanceof Nazwa;

export class Zdanie {
  readonly #tekst: string;

  private constructor(tekst: string) { this.#tekst = tekst; }

  static z<const C extends readonly (string | Wartosc)[]>(...czesci: { [K in keyof C]: C[K] & BezCyfr<C[K]> }): Zdanie {
    return new Zdanie(czesci.map((c: string | Wartosc) => (jestWartoscia(c) ? c.tekst : c)).join(''));
  }

  get tekst(): string { return this.#tekst; }
}

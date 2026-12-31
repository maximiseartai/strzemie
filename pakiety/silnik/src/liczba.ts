import { string as tekstowy } from 'zod';

import type { IdNormy } from './normy.ts';
import type { Krok } from './wyniki.ts';
import { tex, texKrotko } from './zapis.ts';

const TEKST = tekstowy();

type Sciezka = readonly string[];

export interface MiejsceWDokumencie {
  readonly dokument: Dokument;
  readonly sciezka: Sciezka;
}

export type Dokument = object;

export type ZrodloLiczby = Liczba | Wybor;

declare const ZE_WZORU: unique symbol;

export type ZrodlaLiczby = readonly ZrodloLiczby[] & { readonly [ZE_WZORU]: true };

export interface BrakZrodel {
  readonly brak: string;
}

export interface Podstawione {
  readonly podstawienie: string;
  readonly z: ZrodlaLiczby | BrakZrodel;
}

export type PochodzenieLiczby =
  | ({ readonly rodzaj: 'dane' } & MiejsceWDokumencie)
  | { readonly rodzaj: 'norma'; readonly norma: IdNormy; readonly punkt: string; readonly z: readonly ZrodloLiczby[] }
  | { readonly rodzaj: 'przyjeta'; readonly powod: string }
  | { readonly rodzaj: 'rachunek'; readonly nazwa: string; readonly z: readonly ZrodloLiczby[]; readonly prostoZDanych?: boolean }
  | { readonly rodzaj: 'nieznane'; readonly nazwa: string }
  | { readonly rodzaj: 'krok'; readonly krok: Krok };

export type Dane<T> = T extends number ? Liczba
  : T extends readonly (infer U)[] ? readonly Dane<U>[]
    : T extends Dokument ? { readonly [K in keyof T]: Dane<T[K]> } : T;

class DopieroPytane {
  readonly rodzaj = 'rachunek';
  readonly nazwa: string;
  readonly prostoZDanych: boolean;
  readonly #znajdz: () => readonly ZrodloLiczby[];
  #znalezione: readonly ZrodloLiczby[] | null = null;

  constructor(nazwa: string, prostoZDanych: boolean, znajdz: () => readonly ZrodloLiczby[]) {
    this.nazwa = nazwa;
    this.prostoZDanych = prostoZDanych;
    this.#znajdz = znajdz;
  }

  get z(): readonly ZrodloLiczby[] { return (this.#znalezione ??= this.#znajdz()); }
}

const miejscaWidokow = new WeakMap<Dokument, MiejsceWDokumencie>();

const zKrokow = new WeakMap<Krok, Liczba>();

const NUMER = /^\d+$/;

export class Wybor {
  readonly wartosc: string;
  readonly #miejsce: MiejsceWDokumencie;

  private constructor(wartosc: string, miejsce: MiejsceWDokumencie) {
    this.wartosc = wartosc;
    this.#miejsce = miejsce;
  }

  static zPola<T extends Dokument>(widok: T, pole: keyof T & string): Wybor {
    const miejsce = miejscaWidokow.get(widok);

    if (!miejsce) throw new Error(`Pole „${pole}” trzeba czytać z tego, co oddaje Liczba.dane.`);

    return new Wybor(String(widok[pole]), { dokument: miejsce.dokument, sciezka: [...miejsce.sciezka, pole] });
  }

  static zMiejsca(miejsce: MiejsceWDokumencie, wartosc: string): Wybor {
    return new Wybor(wartosc, miejsce);
  }

  get miejsce(): MiejsceWDokumencie { return this.#miejsce; }
}

export class Liczba {
  readonly wartosc: number;
  readonly jednostka: string;
  readonly #pochodzenie: PochodzenieLiczby;

  private constructor(wartosc: number, jednostka: string, pochodzenie: PochodzenieLiczby) {
    this.wartosc = wartosc;
    this.jednostka = jednostka;
    this.#pochodzenie = pochodzenie;
  }

  static dane<T extends Dokument>(dokument: T): Dane<T> {
    return Liczba.#widok(dokument, { dokument, sciezka: [] });
  }

  static zMiejsca(miejsce: MiejsceWDokumencie): ZrodloLiczby | null {
    const wartosc = miejsce.sciezka.reduce<Dokument | string | number | undefined>((v, krok) => (Object(v) === v ? new Map<string, Dokument | string | number>(Object.entries(v as Dokument)).get(krok) : undefined), miejsce.dokument);

    if (Number.isFinite(wartosc)) return new Liczba(Number(wartosc), '', { rodzaj: 'dane', ...miejsce });

    const tekst = TEKST.safeParse(wartosc);

    return tekst.success ? Wybor.zMiejsca(miejsce, tekst.data) : null;
  }

  static zNormy(wartosc: number, { norma, punkt, jednostka = '' }: { norma: IdNormy; punkt: string; jednostka?: string }, ...z: readonly ZrodloLiczby[]): Liczba {
    return new Liczba(wartosc, jednostka, { rodzaj: 'norma', norma, punkt, z });
  }

  static przyjeta(powod: string, wartosc: number, jednostka: string): Liczba {
    return new Liczba(wartosc, jednostka, { rodzaj: 'przyjeta', powod });
  }

  static zRachunku(nazwa: string, wartosc: number, jednostka: string, z: readonly ZrodloLiczby[] | (() => readonly ZrodloLiczby[])): Liczba {
    if (Array.isArray(z)) return z.length === 0 ? Liczba.bezZrodla(nazwa, wartosc, jednostka) : new Liczba(wartosc, jednostka, { rodzaj: 'rachunek', nazwa, z });

    return new Liczba(wartosc, jednostka, new DopieroPytane(nazwa, false, z as () => readonly ZrodloLiczby[]));
  }

  static prostoZDanych(nazwa: string, wartosc: number, jednostka: string, znajdz: () => readonly ZrodloLiczby[]): Liczba {
    return new Liczba(wartosc, jednostka, new DopieroPytane(nazwa, true, znajdz));
  }

  static bezZrodla(nazwa: string, wartosc: number, jednostka: string): Liczba {
    return new Liczba(wartosc, jednostka, { rodzaj: 'nieznane', nazwa });
  }

  static zKroku(krok: Krok): Liczba {
    const jest = zKrokow.get(krok);

    if (jest) return jest;
    const nowa = new Liczba(krok.wynik, krok.jednostka, { rodzaj: 'krok', krok });
    zKrokow.set(krok, nowa);

    return nowa;
  }

  get pochodzenie(): PochodzenieLiczby { return this.#pochodzenie; }

  get krok(): Krok | null { return this.#pochodzenie.rodzaj === 'krok' ? this.#pochodzenie.krok : null; }

  static #widok<T extends Dokument>(o: T, miejsce: MiejsceWDokumencie): Dane<T> {
    const widok = new Proxy<T>(o, {
      get(cel, pole) {
        const v = cel[pole as keyof T];

        if (Array.isArray(cel) && !NUMER.test(String(pole))) return v;
        const sciezka = [...miejsce.sciezka, String(pole)];

        if (Number.isFinite(v)) return new Liczba(Number(v), '', { rodzaj: 'dane', dokument: miejsce.dokument, sciezka });

        return Object(v) === v ? Liczba.#widok(v as T[keyof T] & Dokument, { dokument: miejsce.dokument, sciezka }) : v;
      },
    });

    miejscaWidokow.set(widok, miejsce);

    return widok as Dane<T>;
  }
}

type KrotkiZapis = Parameters<typeof texKrotko> extends [number, ...infer Reszta] ? Reszta : never;

export class Czlon {
  readonly #tekst: string;
  readonly #z: readonly ZrodloLiczby[];

  private constructor(tekst: string, z: readonly ZrodloLiczby[]) {
    this.#tekst = tekst;
    this.#z = z;
  }

  static #zloz(teksty: TemplateStringsArray, wstawki: readonly (Liczba | Czlon)[]): Czlon {
    const czlony = wstawki.map((w) => (w instanceof Czlon ? w : Czlon.wpisz(w)));

    return new Czlon(teksty.raw.map((tekst, i) => (i === 0 ? tekst : `${czlony[i - 1]!.#tekst}${tekst}`)).join(''), czlony.flatMap((c) => c.#z));
  }

  static wpisz(liczba: Liczba, miejsca = 1, razy = 1): Czlon {
    return new Czlon(tex(liczba.wartosc * razy, miejsca), [liczba]);
  }

  static wpiszKrotko(liczba: Liczba, ...miejsca: KrotkiZapis): Czlon {
    return new Czlon(texKrotko(liczba.wartosc, ...miejsca), [liczba]);
  }

  static nieDecyduje(co: Liczba | Czlon, miejsca = 1, razy = 1): Czlon {
    return new Czlon(co instanceof Czlon ? co.#tekst : tex(co.wartosc * razy, miejsca), []);
  }

  static czlon(teksty: TemplateStringsArray, ...wstawki: readonly (Liczba | Czlon)[]): Czlon {
    return Czlon.#zloz(teksty, wstawki);
  }

  static takze(zrodla: readonly ZrodloLiczby[]): Czlon {
    return new Czlon('', zrodla);
  }

  static ciag(czlony: readonly [Czlon, ...Czlon[]], spojnik: string): Czlon {
    return new Czlon(czlony.map((c) => c.#tekst).join(spojnik), czlony.flatMap((c) => c.#z));
  }

  static podstaw(teksty: TemplateStringsArray, pierwsza: Liczba | Czlon, ...reszta: readonly (Liczba | Czlon)[]): Podstawione {
    const calosc = Czlon.#zloz(teksty, [pierwsza, ...reszta]);

    return { podstawienie: calosc.#tekst, z: calosc.#z as ZrodlaLiczby };
  }
}

export const { ciag, czlon, nieDecyduje, podstaw, takze, wpisz, wpiszKrotko } = Czlon;

export const bezZrodel = (powod: string, podstawienie: string): Podstawione => ({ podstawienie, z: { brak: powod } });

const jestZrodlem = (z: ZrodloLiczby): boolean => z instanceof Liczba || z instanceof Wybor;

export const zrodlaKroku = ({ z }: Pick<Krok, 'z'>): readonly ZrodloLiczby[] | null => (z && !('brak' in z) && z.every(jestZrodlem) ? z : null);

export interface Droga {
  readonly liczby: readonly Liczba[];
  readonly dane: readonly MiejsceWDokumencie[];
  readonly urwana: readonly Liczba[];
}

export function zrodlaLiczby(liczba: Liczba): readonly ZrodloLiczby[] | null {
  const { pochodzenie } = liczba;

  switch (pochodzenie.rodzaj) {
    case 'dane':
    case 'przyjeta':
      return [];
    case 'nieznane':
      return null;
    case 'norma':
      return pochodzenie.z;
    case 'rachunek':
      return pochodzenie.z.length > 0 ? pochodzenie.z : null;
    case 'krok':
      return zrodlaKroku(pochodzenie.krok);
    default:
      return pochodzenie satisfies never;
  }
}

export type SkadDana = (miejsce: MiejsceWDokumencie) => readonly ZrodloLiczby[] | null;

const zDokumentu: SkadDana = () => null;

const miejsceZrodla = (zrodlo: ZrodloLiczby): MiejsceWDokumencie | null => (zrodlo instanceof Wybor ? zrodlo.miejsce : zrodlo.pochodzenie.rodzaj === 'dane' ? zrodlo.pochodzenie : null);

export function zrodlaWprost(zrodlo: ZrodloLiczby, skad: SkadDana = zDokumentu): readonly ZrodloLiczby[] | null {
  const miejsce = miejsceZrodla(zrodlo);
  const wyzej = miejsce && skad(miejsce);

  if (wyzej) return wyzej.length > 0 ? wyzej : null;

  return zrodlo instanceof Liczba ? zrodlaLiczby(zrodlo) : [];
}

export function droga(koniec: Liczba, skad: SkadDana = zDokumentu): Droga {
  const [byly, urwana] = [new Set<ZrodloLiczby>(), [] as Liczba[]];
  const dane = new Map<Dokument, Map<string, MiejsceWDokumencie>>();

  const zapisz = (miejsce: MiejsceWDokumencie): void => {
    const wDokumencie = dane.get(miejsce.dokument) ?? new Map<string, MiejsceWDokumencie>();
    dane.set(miejsce.dokument, wDokumencie.set(miejsce.sciezka.join('.'), miejsce));
  };

  const doPrzejscia: ZrodloLiczby[] = [koniec];

  for (let zrodlo = doPrzejscia.pop(); zrodlo !== undefined; zrodlo = doPrzejscia.pop()) {
    if (byly.has(zrodlo)) continue;
    byly.add(zrodlo);

    const miejsce = miejsceZrodla(zrodlo);
    const dalej = zrodlaWprost(zrodlo, skad);

    if (miejsce && dalej?.length === 0) zapisz(miejsce);

    if (dalej) doPrzejscia.push(...dalej);
    else if (zrodlo instanceof Liczba) urwana.push(zrodlo);
  }

  return { liczby: [...byly].filter((q) => q instanceof Liczba), dane: [...dane.values()].flatMap((q) => [...q.values()]), urwana };
}

export function krokiDrogi(koniec: Liczba): ReadonlySet<Krok> {
  const [byly, kroki] = [new Set<Liczba>(), new Set<Krok>()];
  const doPrzejscia = [koniec];

  for (let liczba = doPrzejscia.pop(); liczba !== undefined; liczba = doPrzejscia.pop()) {
    if (byly.has(liczba)) continue;
    byly.add(liczba);

    if (liczba.krok) kroki.add(liczba.krok);

    if (liczba.pochodzenie.rodzaj === 'rachunek' && liczba.pochodzenie.prostoZDanych) continue;
    doPrzejscia.push(...(zrodlaLiczby(liczba) ?? []).filter((z) => z instanceof Liczba));
  }

  return kroki;
}

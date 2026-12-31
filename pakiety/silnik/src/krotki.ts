type Rzecz = object | number | string;

export type Niepusta<T> = readonly [T, ...T[]];

export const wPare = <T, U>([a, b]: readonly [T, T], f: (t: T) => U): [U, U] => [f(a), f(b)];

export const wTrojke = <T, U>([a, b, c]: readonly [T, T, T], f: (t: T) => U): [U, U, U] => [f(a), f(b), f(c)];

export const naNiepustej = <T, U>([pierwszy, ...reszta]: Niepusta<T>, f: (t: T) => U): [U, ...U[]] => [f(pierwszy), ...reszta.map((t) => f(t))];

export const ostatni = <T>(lista: Niepusta<T>): T => lista.at(-1) ?? lista[0];

export function kolejnePary<T extends Rzecz>(lista: readonly T[]): [T, T][] {
  const pary: [T, T][] = [];
  let poprzedni: T | null = null;

  for (const t of lista) {
    if (poprzedni !== null) pary.push([poprzedni, t]);
    poprzedni = t;
  }

  return pary;
}

export function paryWKolo<T extends Rzecz>(lista: readonly T[]): [T, T][] {
  const [pierwszy] = lista;
  const koniec = lista.at(-1);

  if (pierwszy === undefined || koniec === undefined) return [];
  const pary = kolejnePary(lista);

  pary.push([koniec, pierwszy]);

  return pary;
}

export function trojkiWKolo<T extends Rzecz>(lista: readonly T[]): [T, T, T][] {
  const [pierwszy, ...dalsze] = lista;
  const koniec = lista.at(-1);

  if (pierwszy === undefined || koniec === undefined) return [];
  const trojki: [T, T, T][] = [];
  let przed: T = koniec;
  let ten: T = pierwszy;

  for (const po of dalsze) {
    trojki.push([przed, ten, po]);
    przed = ten;
    ten = po;
  }

  trojki.push([przed, ten, pierwszy]);

  return trojki;
}

export function wymagane<T>(wartosc: T | null | undefined, czego: string): T {
  if (wartosc === null || wartosc === undefined) throw new Error(`Brakuje: ${czego}.`);

  return wartosc;
}

export function element(tablica: ArrayLike<number>, i: number): number {
  const v = tablica[i];

  if (v === undefined) throw new RangeError(`Tablica ma ${tablica.length} liczb, a czytany jest numer ${i}.`);

  return v;
}

export const jestKluczem = <O extends object>(o: O, klucz: PropertyKey): klucz is keyof O => Object.hasOwn(o, klucz);

export function klucze<O extends object>(o: O): (keyof O & string)[] {
  return Object.keys(o).filter((k) => jestKluczem(o, k));
}

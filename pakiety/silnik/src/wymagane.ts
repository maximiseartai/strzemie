interface NullJestTuWartoscia {
  readonly 'null i undefined znaczą tu co innego: porównaj z undefined albo dopisz ?? null': never;
}

type JedenBrak<T> = null extends T ? (undefined extends T ? NullJestTuWartoscia : T) : T;

type Cokolwiek = object | string | number | boolean | bigint | symbol;

function obecne<T extends Cokolwiek>(wartosc: T | null | undefined, czego: string): T {
  if (wartosc === null || wartosc === undefined) throw new Error(`Brakuje: ${czego}.`);

  return wartosc;
}

export function wymagane<T>(wartosc: JedenBrak<T>, czego: string): NonNullable<T>;
export function wymagane<T extends Cokolwiek>(wartosc: T | null | undefined, czego: string): T {
  return obecne(wartosc, czego);
}

export const ostatni = <T extends Cokolwiek>(lista: readonly T[], czego: string): T => obecne(lista.at(-1), czego);

export const pierwszy = <T extends Cokolwiek>(lista: readonly T[], czego: string): T => obecne(lista[0], czego);

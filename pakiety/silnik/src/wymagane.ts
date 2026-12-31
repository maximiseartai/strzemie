export function wymagane<T>(wartosc: T | null | undefined, czego: string): T {
  if (wartosc === null || wartosc === undefined) throw new Error(`Brakuje: ${czego}.`);

  return wartosc;
}

export const ostatni = <T>(lista: readonly T[], czego: string): T => wymagane(lista.at(-1), czego);

export const pierwszy = <T>(lista: readonly T[], czego: string): T => wymagane(lista[0], czego);

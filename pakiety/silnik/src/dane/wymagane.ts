export function wymagane<T>(wartosc: T | undefined, czegoBrakuje: string): T {
  if (wartosc === undefined) throw new Error(`Brakuje: ${czegoBrakuje}.`);

  return wartosc;
}

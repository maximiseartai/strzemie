export interface Czesc {
  readonly nr: number;
  readonly ile: number;
}

export function wczytajCzesc(tekst: string): Czesc {
  const [nr = Number.NaN, ile = Number.NaN] = tekst.split('/').map(Number);

  if (!Number.isInteger(nr) || !Number.isInteger(ile) || nr < 1 || nr > ile) {
    throw new Error(`Część „${tekst}” ma mieć postać numer/ile, na przykład 2/4.`);
  }

  return { nr, ile };
}

export function mojePomiary<T extends { readonly nazwa: string }>(pomiary: readonly T[], { nr, ile }: Czesc): T[] {
  return pomiary.toSorted((a, b) => (a.nazwa < b.nazwa ? -1 : 1)).filter((_, i) => i % ile === nr - 1);
}

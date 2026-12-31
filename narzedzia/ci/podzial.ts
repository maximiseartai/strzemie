export type Czasy = Readonly<Record<string, number>>;

export interface Praca {
  readonly nazwa: string;
  readonly czasS: number;
}

interface PracaPoKolei extends Praca {
  readonly kolejnosc: number;
}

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

export function mediana(wartosci: readonly number[]): number {
  const posortowane = wartosci.toSorted((a, b) => a - b);

  return posortowane[Math.floor(posortowane.length / 2)] ?? 0;
}

export function zCzasem(nazwy: readonly string[], zmierzone: Czasy, najmniejS = 0): Praca[] {
  const typowyS = mediana(Object.values(zmierzone).filter((czasS) => czasS > 0));

  return nazwy.map((nazwa) => ({ nazwa, czasS: Math.max(najmniejS, zmierzone[nazwa] ?? typowyS) }));
}

export function czasCzesci(czasyPoKoleiS: readonly number[], naraz: number): number {
  const zajeteDo = Array.from({ length: naraz }, () => 0);

  for (const czasS of czasyPoKoleiS) {
    const najwczesniej = zajeteDo.indexOf(Math.min(...zajeteDo));

    zajeteDo[najwczesniej] = (zajeteDo[najwczesniej] ?? 0) + czasS;
  }

  return Math.max(...zajeteDo);
}

function poKolei(prace: readonly PracaPoKolei[]): PracaPoKolei[] {
  return prace.toSorted((a, b) => a.kolejnosc - b.kolejnosc);
}

export function podziel(prace: readonly Praca[], ileCzesci: number, naraz: number): string[][] {
  const czesci = Array.from({ length: ileCzesci }, (): PracaPoKolei[] => []);

  const odNajdluzszej = prace.map((praca, kolejnosc) => ({ ...praca, kolejnosc })).toSorted((a, b) => b.czasS - a.czasS || a.kolejnosc - b.kolejnosc);

  for (const praca of odNajdluzszej) {
    const poDodaniu = czesci.map((czesc) => {
      const razem = [...czesc, praca];

      return { koniecS: czasCzesci(poKolei(razem).map(({ czasS }) => czasS), naraz), sumaS: razem.reduce((suma, { czasS }) => suma + czasS, 0), ile: razem.length };
    });

    const [najlepsza] = [...poDodaniu.keys()].toSorted((a, b) => {
      const [x, y] = [poDodaniu[a], poDodaniu[b]];

      return x === undefined || y === undefined ? 0 : x.koniecS - y.koniecS || x.sumaS - y.sumaS || x.ile - y.ile || a - b;
    });

    czesci[najlepsza ?? 0]?.push(praca);
  }

  return czesci.map((czesc) => poKolei(czesc).map(({ nazwa }) => nazwa));
}

export function mojaCzesc(prace: readonly Praca[], { nr, ile }: Czesc, naraz: number): string[] {
  return podziel(prace, ile, naraz)[nr - 1] ?? [];
}

import type { Uwaga } from '../src/index.ts';

export interface ListaElementow<D> {
  readonly pole: string;
  readonly ile: (dokument: D) => number;
  readonly zeZmienionym: (dokument: D, nr: number) => D | null;
}

export interface Badanie<D> {
  readonly dokument: D;
  readonly listy: readonly ListaElementow<D>[];
  readonly policz: (dokument: D) => { readonly liczby: readonly number[]; readonly uwagi: readonly Uwaga[] } | null;
}

export function listaElementow<D, E>(pole: string, wez: (dokument: D) => E[], zmieniony: (element: E) => E | null): ListaElementow<D> {
  return {
    pole,
    ile: (dokument) => wez(dokument).length,
    zeZmienionym(dokument, nr) {
      const kopia = structuredClone(dokument);
      const lista = wez(kopia);
      const inny = zmieniony(lista[nr]!);

      if (inny === null) {
        return null;
      }

      lista[nr] = inny;

      return kopia;
    },
  };
}

const WIELKOSCI_OBCIAZENIA = new Set(['P', 'M', 'T', 'q', 'q1', 'q2', 't1', 't2', 'roznica', 'roznicaBok', 'rownomierna', 'N', 'H']);

const ILE_RAZY = 1.7;

const PODATNA = 1234;

type Zamiana = Parameters<typeof JSON.parse>[1];

function zmienionyZapis<E>(element: E, zamien: Zamiana): E | null {
  const przed = JSON.stringify(element);
  const po: E = JSON.parse(przed, zamien);

  return JSON.stringify(po) === przed ? null : po;
}

const razy = (wartosc: number | string): number | string => (Number.isFinite(wartosc) ? ILE_RAZY * Number(wartosc) : wartosc);

export const mocniejszeObciazenie = <E>(obciazenie: E): E | null => zmienionyZapis(obciazenie, (klucz, wartosc) => {
  if (klucz === 'ruch') {
    return Object.fromEntries(Object.entries<number>(wartosc).map(([kierunek, ile]) => [kierunek, razy(ile)]));
  }

  return WIELKOSCI_OBCIAZENIA.has(klucz) ? razy(wartosc) : wartosc;
});

export const innaSztywnosc = <E>(podpora: E): E | null => zmienionyZapis(podpora, (klucz, wartosc) => {
  if (wartosc === 'zablokowany') {
    return { sztywnosc: PODATNA };
  }

  return klucz === 'sztywnosc' ? razy(wartosc) : wartosc;
});

function rozne(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) {
    return true;
  }

  const skala = a.reduce((najwieksza, v) => (Number.isFinite(v) ? Math.max(najwieksza, Math.abs(v)) : najwieksza), 0);

  return a.some((v, i) => !Object.is(v, b[i]) && !(Math.abs(v - b[i]!) <= 1e-12 * skala));
}

const oPolu = (pole: string) => (uwaga: Uwaga): boolean => uwaga.pole === pole || uwaga.pole?.startsWith(`${pole}.`) === true;

export function cicheElementy<D>({ dokument, listy, policz }: Badanie<D>): string[] {
  const wzor = policz(dokument);

  if (wzor === null) {
    return [];
  }

  return listy.flatMap(({ pole, ile, zeZmienionym }) => Array.from({ length: ile(dokument) }, (_, nr) => `${pole}.${nr}`).filter((poleElementu, nr) => {
    const zmieniony = zeZmienionym(dokument, nr);

    if (zmieniony === null || wzor.uwagi.some(oPolu(poleElementu))) {
      return false;
    }

    const po = policz(zmieniony);

    return po !== null && !rozne(wzor.liczby, po.liczby);
  }));
}

import { z } from 'zod';

export const zOdpowiedz = z.object({
  zadanie: z.string(),
  numer: z.number(),
  wielkosc: z.string(),
  wartosc: z.number().nullable(),
  belka: z.string().nullable(),
  kiedy: z.number(),
});

export type Odpowiedz = z.infer<typeof zOdpowiedz>;

export interface Wpisana extends Odpowiedz {
  readonly wartosc: number;
}

export const kluczOdpowiedzi = ({ zadanie, numer, wielkosc }: Pick<Odpowiedz, 'zadanie' | 'numer' | 'wielkosc'>): string => JSON.stringify([zadanie, numer, wielkosc]);

export const poczatekKluczy = (zadanie: string): string => `${JSON.stringify([zadanie]).slice(0, -1)},`;

export function najnowsze(...zrodla: readonly (readonly Odpowiedz[])[]): Odpowiedz[] {
  const wedlugKlucza = new Map<string, Odpowiedz>();

  for (const o of zrodla.flat()) {
    const dotad = wedlugKlucza.get(kluczOdpowiedzi(o));

    if (dotad === undefined || o.kiedy >= dotad.kiedy) wedlugKlucza.set(kluczOdpowiedzi(o), o);
  }

  return [...wedlugKlucza.values()];
}

export const jestDoInnejBelki = (o: Odpowiedz, belka: string | null): boolean => o.belka !== null && belka !== null && o.belka !== belka;

const jestWpisana = (o: Odpowiedz): o is Wpisana => o.wartosc !== null;

export const wpisaneDla = (odpowiedzi: readonly Odpowiedz[], numer: number | null): Wpisana[] => odpowiedzi.filter(jestWpisana).filter((o) => o.numer === numer);

export const jakoLiczby = (wpisane: readonly Wpisana[]): Record<string, number> => Object.fromEntries(wpisane.map((o) => [o.wielkosc, o.wartosc]));

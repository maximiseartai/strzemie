import { ocen, odpowiedzSlownie, ulozRozmowe, type OdpowiedzStudenta, type Pytanie } from '@strzemie/obrona';

interface Udzielona {
  readonly odpowiedz: OdpowiedzStudenta;
  readonly naCo: string;
}

export interface Rozmowa {
  readonly rozmowy: readonly (readonly string[])[];
  readonly nr: number;
  readonly powtorka: boolean;
  readonly odpowiedzi: ReadonlyMap<string, Udzielona>;
}

export const NIEZACZETA: Rozmowa = { rozmowy: [], nr: 0, powtorka: false, odpowiedzi: new Map() };

const naCo = (p: Pytanie): string => `${p.tresc.tekst}\n${odpowiedzSlownie(p.odpowiedz)}`;

export const kolejna = ({ rozmowy }: Rozmowa, pytania: readonly Pytanie[]): Rozmowa => ({ ...NIEZACZETA, rozmowy: [...rozmowy, ulozRozmowe(pytania, rozmowy).map((p) => p.id)] });

export const zadane = ({ rozmowy }: Rozmowa, pytania: readonly Pytanie[]): Pytanie[] => (rozmowy.at(-1) ?? []).flatMap((id) => pytania.find((p) => p.id === id) ?? []);

export function udzielona({ odpowiedzi }: Rozmowa, p: Pytanie): OdpowiedzStudenta | null {
  const jest = odpowiedzi.get(p.id);

  return jest?.naCo === naCo(p) ? jest.odpowiedz : null;
}

export const odpowiedz = (r: Rozmowa, p: Pytanie, co: OdpowiedzStudenta): Rozmowa => ({ ...r, odpowiedzi: new Map([...r.odpowiedzi, [p.id, { odpowiedz: co, naCo: naCo(p) }]]) });

export const dalej = (r: Rozmowa, ile: number): Rozmowa => ({ ...r, nr: r.powtorka ? ile : r.nr + 1, powtorka: false });

export const wrocDo = (r: Rozmowa, p: Pytanie, nr: number): Rozmowa => ({ ...r, nr, powtorka: true, odpowiedzi: new Map([...r.odpowiedzi].filter(([id]) => id !== p.id)) });

export interface DoPowtorki {
  readonly p: Pytanie;
  readonly nr: number;
}

export const doPowtorki = (r: Rozmowa, pytania: readonly Pytanie[]): DoPowtorki[] => zadane(r, pytania).flatMap((p, nr) => {
  const jest = udzielona(r, p);
  const wynik = jest && ocen(p, jest).wynik;

  return wynik === 'dobrze' || wynik === 'blisko' ? [] : [{ p, nr }];
});

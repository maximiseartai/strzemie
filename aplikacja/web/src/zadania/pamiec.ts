import { zPochodzenieAlboBrak, type Pochodzenie } from '@strzemie/dokumenty';
import { NAJWYZSZY_NUMER, zadanieZDanych, type Zadanie } from '@strzemie/zadania';
import { z } from 'zod';
import { create } from 'zustand';
import { szuflada, type Zapisano } from '../api/przegladarka.ts';
import { zOdpowiedz, type Odpowiedz } from './odpowiedzi.ts';

export interface Ukladane {
  readonly klucz: string;
  readonly zadanie: Zadanie;
  readonly od: number;
  readonly ile: number;
  readonly rozdane: readonly Zadanie[];
  readonly zmieniono: string;
}

export interface ZapisaneUkladane extends Ukladane {
  readonly pochodzenie: Pochodzenie;
}

export interface Zaczete {
  readonly klucz: string;
  readonly zadanie: Zadanie;
  readonly numer: number;
  readonly zmieniono: string;
}

interface ZapisanyStudent extends Omit<Zaczete, 'zadanie' | 'numer'> {
  readonly zadanie: Zadanie | null;
  readonly numer: number | null;
  readonly odpowiedzi: Readonly<Record<string, number>>;
}

const zZadanie = z.unknown().transform((surowe): Zadanie | null => {
  const w = zadanieZDanych(surowe);

  return w.ok ? w.zadanie : null;
});

const zRozdane = z.union([z.array(zZadanie), zZadanie.transform((jedyne) => [jedyne])]).transform((wszystkie) => wszystkie.flatMap((zadanie) => zadanie ?? []));

const zNumer = z.number().int().min(1).max(NAJWYZSZY_NUMER);

const zUkladane = z.object({ klucz: z.string(), zadanie: zZadanie, od: zNumer.catch(1), ile: zNumer.catch(30), rozdane: zRozdane, zmieniono: z.string().catch(''), pochodzenie: zPochodzenieAlboBrak });

const zLiczby = z.record(z.string(), z.number().nullable().catch(null)).catch({}).transform((d) => Object.fromEntries(Object.entries(d).flatMap(([wielkosc, v]) => (v === null ? [] : [[wielkosc, v]]))));

const zZapisanyStudent = z.object({ klucz: z.string(), zadanie: zZadanie, numer: zNumer.nullable().catch(null), zmieniono: z.string().catch(''), odpowiedzi: zLiczby });

const sprzedPochodzenia = (zmieniono: string): Pochodzenie => ({ odmiana: `zapisane-${zmieniono.replaceAll(/\W/g, '-')}`, przodkowie: [] });

const NIE_WIADOMO_KIEDY = 0;

const kiedyZmieniono = ({ zmieniono }: { readonly zmieniono: string }): number => Date.parse(zmieniono) || NIE_WIADOMO_KIEDY;

export type Rodowod = Pick<ZapisaneUkladane, 'zmieniono' | 'pochodzenie'>;

const zRodowod = z.object({ zmieniono: z.string().catch(''), pochodzenie: zPochodzenieAlboBrak }).transform(({ zmieniono, pochodzenie }): Rodowod => ({ zmieniono, pochodzenie: pochodzenie ?? sprzedPochodzenia(zmieniono) }));

export const rodowodyWPamieci = szuflada<Rodowod>('zadania', (surowe) => zRodowod.safeParse(surowe).data ?? null, kiedyZmieniono);

export const ukladaneWPamieci = szuflada<ZapisaneUkladane>('zadania', (surowe) => {
  const w = zUkladane.safeParse(surowe);

  if (!w.success || !w.data.zadanie) return null;
  const { zadanie, pochodzenie, zmieniono, ...reszta } = w.data;

  return { ...reszta, zadanie, zmieniono, pochodzenie: pochodzenie ?? sprzedPochodzenia(zmieniono) };
}, kiedyZmieniono);

export const odNajnowszego = (a: { readonly zmieniono: string }, b: { readonly zmieniono: string }): number => b.zmieniono.localeCompare(a.zmieniono);

export const studentWPamieci = szuflada<ZapisanyStudent>('rozwiazania', (surowe) => zZapisanyStudent.safeParse(surowe).data ?? null, kiedyZmieniono);

export const odpowiedziWPamieci = szuflada<Odpowiedz>('odpowiedzi', (surowe) => zOdpowiedz.safeParse(surowe).data ?? null, ({ kiedy }) => kiedy);

export const jestZaczete = (s: ZapisanyStudent): s is ZapisanyStudent & Zaczete => s.zadanie !== null && s.numer !== null;

type NieZapisano = Exclude<Zapisano, 'ok'>;

export type Klopot = NieZapisano | 'odczyt';

interface StanPamieci {
  readonly nieZapisano: NieZapisano | null;
  readonly nieOdczytano: boolean;
}

export const useStanPamieci = create<StanPamieci>(() => ({ nieZapisano: null, nieOdczytano: false }));

export const najwazniejszyKlopot = ({ nieZapisano, nieOdczytano }: StanPamieci): Klopot | null => nieZapisano ?? (nieOdczytano ? 'odczyt' : null);

export const odczytano = (udalo: boolean): void => useStanPamieci.setState({ nieOdczytano: !udalo });

type Zapis = () => Promise<Zapisano>;

interface Nieudany {
  readonly ponow: Zapis;
  readonly odpowiedz: Odpowiedz | null;
}

const nieudane = new Map<string, Nieudany>();

export const nieudaneOdpowiedzi = (zadanie: string): Odpowiedz[] => [...nieudane.values()].flatMap(({ odpowiedz }) => (odpowiedz?.zadanie === zadanie ? [odpowiedz] : []));

export async function zapamietaj(co: string, zapis: Zapis, odpowiedz: Odpowiedz | null = null): Promise<boolean> {
  const wynik = await zapis();

  if (wynik !== 'ok') {
    nieudane.set(co, { ponow: zapis, odpowiedz });
    useStanPamieci.setState({ nieZapisano: wynik });

    return false;
  }

  nieudane.delete(co);
  await ponowNieudane();

  return true;
}

export async function ponowNieudane(): Promise<void> {
  for (const [dawne, nieudany] of nieudane) {
    if ((await nieudany.ponow()) !== 'ok') return;

    if (nieudane.get(dawne) === nieudany) nieudane.delete(dawne);
  }

  useStanPamieci.setState({ nieZapisano: null });
}

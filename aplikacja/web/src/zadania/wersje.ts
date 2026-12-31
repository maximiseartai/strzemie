import { ocenZapis, polaczPochodzenie, type Pochodzenie } from '@strzemie/dokumenty';
import { idTakzeBezHttps } from '../api/nowe-id.ts';
import { odNajnowszego, ukladaneWPamieci, zapamietaj, type Ukladane, type ZapisaneUkladane } from './pamiec.ts';
import { zapisBezKolejnosciPol } from './rozdane.ts';

type ZPochodzeniem = Pick<ZapisaneUkladane, 'pochodzenie'>;

const wobec = (naLiscie: Pochodzenie, moja: Pochodzenie): ReturnType<typeof ocenZapis> => ocenZapis({ rewizja: null, pochodzenie: naLiscie }, { rewizja: null, pochodzenie: moja });

const zastapiona = (w: ZPochodzeniem, wszystkie: readonly ZPochodzeniem[]): boolean => wszystkie.some((v) => wobec(w.pochodzenie, v.pochodzenie) === 'zapisz');

export const niezastapione = <T extends ZapisaneUkladane>(wszystkie: readonly T[]): T[] => wszystkie.filter((w) => !zastapiona(w, wszystkie)).toSorted(odNajnowszego);

const kluczWersji = ({ klucz, pochodzenie }: ZapisaneUkladane): string => `${klucz} ${pochodzenie.odmiana}`;

const wTymOknie = new Map<string, Pochodzenie>();

export const zaczynamOd = ({ klucz, pochodzenie }: ZapisaneUkladane): void => void wTymOknie.set(klucz, pochodzenie);

export function znamTez({ klucz, pochodzenie }: ZapisaneUkladane): void {
  const moje = wTymOknie.get(klucz);

  if (moje) wTymOknie.set(klucz, polaczPochodzenie(pochodzenie, moje));
}

function nastepna(klucz: string): Pochodzenie {
  const pochodzenie = polaczPochodzenie(wTymOknie.get(klucz) ?? null, { odmiana: idTakzeBezHttps(), przodkowie: [] });
  wTymOknie.set(klucz, pochodzenie);

  return pochodzenie;
}

async function posprzatajZastapione(klucz: string): Promise<ZapisaneUkladane[]> {
  const wPamieci = (await ukladaneWPamieci.wszystkie(klucz)) ?? [];
  const wersje = wPamieci.map((w) => w.wartosc);
  await Promise.all(wPamieci.filter((w) => zastapiona(w.wartosc, wersje)).map((w) => ukladaneWPamieci.usun(w.klucz)));

  return niezastapione(wersje);
}

export async function najnowszaPo(znana: ZapisaneUkladane): Promise<ZapisaneUkladane> {
  const wersje = niezastapione(((await ukladaneWPamieci.wszystkie(znana.klucz)) ?? []).map((w) => w.wartosc));

  return wersje.find((w) => wobec(znana.pochodzenie, w.pochodzenie) === 'zapisz') ?? znana;
}

export async function porzucMoja(klucz: string): Promise<void> {
  const moja = wTymOknie.get(klucz);

  if (!moja) return;
  const wPamieci = (await ukladaneWPamieci.wszystkie(klucz)) ?? [];
  await Promise.all(wPamieci.filter((w) => ['zapisz', 'jestJuzZapisana'].includes(wobec(w.wartosc.pochodzenie, moja))).map((w) => ukladaneWPamieci.usun(w.klucz)));
  wTymOknie.delete(klucz);
}

export interface PoZapisie {
  readonly zapisano: boolean;
  readonly zInnegoOkna: readonly ZapisaneUkladane[];
}

export async function dopiszWersje(u: Ukladane): Promise<PoZapisie> {
  const moja: ZapisaneUkladane = { ...u, pochodzenie: nastepna(u.klucz) };
  const zapisano = await zapamietaj(`zadanie ${u.klucz}`, () => ukladaneWPamieci.zapisz(kluczWersji(moja), moja));
  const wersje = await posprzatajZastapione(u.klucz);
  const teraz = wTymOknie.get(u.klucz);

  return { zapisano, zInnegoOkna: teraz === moja.pochodzenie ? wersje.filter((w) => wobec(w.pochodzenie, teraz) === 'konflikt') : [] };
}

const naEkranie = ({ zadanie, od, ile }: Ukladane): string => zapisBezKolejnosciPol([zadanie, od, ile]);

export const toSamoZadanie = (a: Ukladane, b: Ukladane): boolean => naEkranie(a) === naEkranie(b);

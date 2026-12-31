import { ocenZapis, polaczPochodzenie, type Pochodzenie } from '@strzemie/dokumenty';
import { idTakzeBezHttps } from '../api/nowe-id.ts';
import type { Zapisano } from '../api/przegladarka.ts';
import { odNajnowszego, rodowodyWPamieci, ukladaneWPamieci, zapamietaj, type Rodowod, type Ukladane, type ZapisaneUkladane } from './pamiec.ts';
import { zapisBezKolejnosciPol } from './rozdane.ts';

const wobec = (naLiscie: Pochodzenie, moja: Pochodzenie): ReturnType<typeof ocenZapis> => ocenZapis({ rewizja: null, pochodzenie: naLiscie }, { rewizja: null, pochodzenie: moja });

const zastapiona = (w: Rodowod, wszystkie: readonly Rodowod[]): boolean => wszystkie.some((v) => wobec(w.pochodzenie, v.pochodzenie) === 'zapisz');

export const niezastapione = <T extends Rodowod>(wszystkie: readonly T[]): T[] => wszystkie.filter((w) => !zastapiona(w, wszystkie)).toSorted(odNajnowszego);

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

interface WpisZRodowodem extends Rodowod {
  readonly wpis: string;
}

const zRodowodami = async (klucz: string): Promise<WpisZRodowodem[]> => ((await rodowodyWPamieci.wszystkie(klucz)) ?? []).map((w) => ({ wpis: w.klucz, ...w.wartosc }));

const usunWpisy = (wpisy: readonly WpisZRodowodem[]): Promise<Zapisano[]> => Promise.all(wpisy.map((w) => ukladaneWPamieci.usun(w.wpis)));

async function posprzatajZastapione(klucz: string): Promise<WpisZRodowodem[]> {
  const wersje = await zRodowodami(klucz);
  await usunWpisy(wersje.filter((w) => zastapiona(w, wersje)));

  return niezastapione(wersje);
}

async function wczytaj({ wpis }: WpisZRodowodem): Promise<ZapisaneUkladane[]> {
  const w = await ukladaneWPamieci.odczytaj(wpis);

  return w.stan === 'jest' ? [w.wartosc] : [];
}

export async function najnowszaPo(znana: ZapisaneUkladane): Promise<ZapisaneUkladane> {
  const nastepca = niezastapione(await zRodowodami(znana.klucz)).find((w) => wobec(znana.pochodzenie, w.pochodzenie) === 'zapisz');
  const [wczytany] = nastepca ? await wczytaj(nastepca) : [];

  return wczytany ?? znana;
}

export async function porzucMoja(klucz: string): Promise<void> {
  const moja = wTymOknie.get(klucz);

  if (!moja) return;
  await usunWpisy((await zRodowodami(klucz)).filter((w) => ['zapisz', 'jestJuzZapisana'].includes(wobec(w.pochodzenie, moja))));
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
  const nieznane = await Promise.all(wersje.filter((w) => wobec(w.pochodzenie, moja.pochodzenie) === 'konflikt').map(wczytaj));

  return { zapisano, zInnegoOkna: wTymOknie.get(u.klucz) === moja.pochodzenie ? nieznane.flat() : [] };
}

const naEkranie = ({ zadanie, od, ile }: Ukladane): string => zapisBezKolejnosciPol([zadanie, od, ile]);

export const toSamoZadanie = (a: Ukladane, b: Ukladane): boolean => naEkranie(a) === naEkranie(b);

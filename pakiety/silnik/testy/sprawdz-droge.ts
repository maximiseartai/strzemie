import { jestCalkowite, liczbyW, poruszone, zmiana, zmienPole } from '../src/co-zmienia.ts';
import { droga, Liczba, zrodlaLiczby, type Dokument, type Droga } from '../src/liczba.ts';

export interface Obraz {
  readonly droga?: (liczba: Liczba) => Droga;
  readonly liczby: ReadonlyMap<string, Liczba>;
  readonly miejsce: string;
}

export interface InneWybory {
  readonly sciezka: readonly string[];
  readonly inne: readonly string[];
}

export interface WynikDrogi {
  readonly par: number;
  readonly naGranicy: number;
  readonly przerzutow: number;
  readonly urwane: readonly string[];
  readonly zapomniane: readonly string[];
  readonly naDarmo: readonly string[];
}

const jestKrokiem = ({ krok }: Liczba): boolean => krok !== null;

const zrodlaSzukaneDopieroNaPytanie = ({ pochodzenie }: Liczba): boolean => pochodzenie.rodzaj === 'rachunek' && !Object.hasOwn(pochodzenie, 'z');

function bezSzukaniaZrodel(konce: readonly Liczba[]): ReadonlySet<Liczba> {
  const liczby = new Set<Liczba>();
  const doPrzejscia = [...konce];

  for (let liczba = doPrzejscia.pop(); liczba !== undefined; liczba = doPrzejscia.pop()) {
    if (liczby.has(liczba)) continue;
    liczby.add(liczba);

    if (!zrodlaSzukaneDopieroNaPytanie(liczba)) doPrzejscia.push(...(zrodlaLiczby(liczba) ?? []).filter((z) => z instanceof Liczba));
  }

  return liczby;
}

export function wszystkieZDrogi(konce: readonly Liczba[]): ReadonlyMap<string, Liczba> {
  const liczby = new Map<string, Liczba>();

  for (const liczba of bezSzukaniaZrodel(konce)) {
    const { pochodzenie } = liczba;
    const nazwa = pochodzenie.rodzaj === 'krok' ? pochodzenie.krok.symbol : pochodzenie.rodzaj === 'rachunek' ? pochodzenie.nazwa : null;

    if (nazwa === null) continue;
    let klucz = nazwa;

    for (let nr = 2; liczby.has(klucz); nr++) klucz = `${nazwa} (${nr})`;
    liczby.set(klucz, liczba);
  }

  return liczby;
}

function doPorownania(baza: Obraz, uklad: Obraz['liczby'], obraz: Obraz | null): readonly string[] {
  const klucze = [...baza.liczby.keys()];

  if (obraz && obraz.liczby.size === uklad.size && [...uklad.keys()].every((k) => obraz.liczby.has(k))) return klucze;

  return klucze.filter((k) => jestKrokiem(baza.liczby.get(k)!));
}

const wspolne = ([pierwsze = [], ...reszta]: readonly (readonly string[])[]): readonly string[] => pierwsze.filter((k) => reszta.every((r) => r.includes(k)));

const NUMER_A_NIE_WIELKOSC = /^(?:nr|ile|wersja)$/u;

const NA_PEWNO_ZMIENILA = 1e-9;

const NA_PEWNO_TA_SAMA = 1e-12;

const ileZmienila = (baza: Obraz, obraz: Obraz | null, klucz: string): number => zmiana(baza.liczby.get(klucz)!.wartosc, obraz?.liczby.get(klucz)?.wartosc ?? Number.NaN);

const sciezkiDrogi = ({ dane }: Droga): ReadonlySet<string> => new Set(dane.map((d) => d.sciezka.join('.')));

export function sprawdzDroge<T extends Dokument>(dokument: T, policz: (dokument: T) => Obraz | null, wybory: readonly InneWybory[] = []): WynikDrogi {
  const wszystko = policz(dokument);

  if (!wszystko) throw new Error('Tego dokumentu nie da się policzyć, więc nie ma drogi do sprawdzenia.');
  const { droga: znajdz = droga } = wszystko;
  const drogi = new Map([...wszystko.liczby].map(([klucz, liczba]) => [klucz, znajdz(liczba)]));
  const urwane = [...drogi].flatMap(([klucz, { urwana }]) => (urwana.length > 0 ? [klucz] : []));
  const baza: Obraz = { ...wszystko, liczby: new Map([...wszystko.liczby].filter(([klucz]) => !urwane.includes(klucz))) };
  const swieca = new Map([...drogi].map(([klucz, znaleziona]) => [klucz, sciezkiDrogi(znaleziona)]));
  const [zapomniane, naDarmo]: [string[], string[]] = [[], []];
  let [par, naGranicy, przerzutow] = [0, 0, 0];

  for (const { wartosc, pochodzenie } of liczbyW(Liczba.dane(dokument))) {
    if (pochodzenie.rodzaj !== 'dane' || wartosc === 0) continue;
    const { sciezka } = pochodzenie;

    if (NUMER_A_NIE_WIELKOSC.test(sciezka.at(-1)!)) continue;
    const obrazy = poruszone(sciezka.at(-1)!, wartosc).map((nowa) => policz(zmienPole(dokument, sciezka, nowa)));

    if (obrazy.some((o) => o?.miejsce !== baza.miejsce)) {
      przerzutow++;
      continue;
    }

    for (const klucz of wspolne(obrazy.map((o) => doPorownania(baza, wszystko.liczby, o)))) {
      const zmiany = obrazy.map((o) => ileZmienila(baza, o, klucz));
      const [najmniej, najwiecej] = [Math.min(...zmiany), Math.max(...zmiany)];
      const zmieniona = (jestCalkowite(sciezka.at(-1)!) ? najwiecej : najmniej) > NA_PEWNO_ZMIENILA;
      par++;

      if (!zmieniona && najwiecej > NA_PEWNO_TA_SAMA) naGranicy++;
      else if (zmieniona !== swieca.get(klucz)!.has(sciezka.join('.'))) (zmieniona ? zapomniane : naDarmo).push(`${klucz} ⇐ ${sciezka.join('.')}`);
    }
  }

  for (const { sciezka, inne } of wybory) {
    const obrazy = inne.map((nowy) => policz(zmienPole(dokument, sciezka, nowy))).filter((o) => o?.miejsce === baza.miejsce);

    if (obrazy.length === 0) przerzutow++;

    for (const klucz of wspolne(obrazy.map((o) => doPorownania(baza, wszystko.liczby, o)))) {
      par++;

      if (obrazy.some((o) => ileZmienila(baza, o, klucz) > NA_PEWNO_ZMIENILA) && !swieca.get(klucz)!.has(sciezka.join('.'))) zapomniane.push(`${klucz} ⇐ ${sciezka.join('.')}`);
    }
  }

  return { par, naGranicy, przerzutow, urwane, zapomniane, naDarmo };
}

/**
 * Plik zadania. Zadanie to dane: wzór belki, zakresy liczb, pytania i typowe błędy. Program nie zna żadnego tematu z nazwy, więc nowy
 * rocznik to nowy plik albo nowe zakresy. Opis pól: docs/ZADANIA.md.
 */
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';
import type { Wielkosc } from './element.ts';
import { ELEMENTY, IDY_ELEMENTOW, type DaneElementu } from './elementy.ts';
import { bezpieczna, odczytaj, wstaw } from './sciezki.ts';
import { BladWzoru, MIEJSCA, NAJDLUZSZY_WZOR, symbole, wartoscPola, zaokraglij, type Wartosc, type Wartosci } from './wzor.ts';

export const WERSJA = 2;

const WERSJA_BEZ_ROZDANYCH = 1;
/** Za ostatnim numerem kolejka i tak idzie dalej, ale każdy numer wymaga policzenia wszystkich przed nim. */
export const NAJWYZSZY_NUMER = 2000;
export const LIMITY = { znakow: 512 * 1024, parametrow: 12, wartosci: 200, kombinacji: 1e9, pytan: 40, bledow: 24, pol: 400, rozdan: 20 } as const;

const tekst = (ile: number) => z.string().trim().min(1).max(ile);
const liczba = z.number().min(-1e6).max(1e6).refine((v) => Math.abs(v - zaokraglij(v)) < 1e-9, `Najwyżej ${MIEJSCA} miejsca po przecinku.`);
const wartosc = z.union([liczba, z.string().max(NAJDLUZSZY_WZOR + 1), z.boolean()]);
/** Symbol zaczyna się od litery, więc żaden nie udaje numeru ani nazwy z JavaScriptu. */
const zSymbol = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,11}$/).refine(bezpieczna, 'Ta nazwa jest zastrzeżona.');
const zSciezka = z.string().max(120).refine(bezpieczna, 'Nie ma takiego pola.');
const zWielkosc = z.string().min(1).max(60).refine(bezpieczna, 'Nie ma takiej wielkości.');

const zParametr = z.strictObject({
  nazwa: tekst(80),
  jednostka: z.string().max(12).optional(),
  /** Zakres z krokiem. */
  od: liczba.optional(),
  do: liczba.optional(),
  co: liczba.positive().optional(),
  /** Albo lista. */
  z: z.array(z.union([liczba, tekst(40)])).min(1).max(LIMITY.wartosci).optional(),
}).refine((p) => (p.z ? p.od === undefined && p.do === undefined && p.co === undefined : p.od !== undefined && p.do !== undefined && p.co !== undefined), 'Podaj od, do i co albo listę wartości.')
  .refine((p) => p.z !== undefined || p.do! >= p.od!, 'Koniec zakresu leży przed początkiem.')
  .refine((p) => p.z !== undefined || (p.do! - p.od!) / p.co! < LIMITY.wartosci, `Zakres ma ponad ${LIMITY.wartosci} wartości. Zwiększ krok.`);

const zPytanie = z.strictObject({
  wielkosc: zWielkosc,
  /** Jaka część wyniku wolno się różnić, na przykład 0,02. */
  tolerancja: z.number().min(0.001).max(0.5),
  punkty: z.number().min(0).max(1000),
});

const zBlad = z.strictObject({ nazwa: tekst(120), zmiana: z.record(zSciezka, wartosc).refine((r) => Object.keys(r).length > 0, 'Błąd musi coś zmieniać.') });

const zPlik = z.strictObject({
  format: z.literal('strzemie-zadanie'),
  wersja: z.literal([WERSJA_BEZ_ROZDANYCH, WERSJA]),
  tytul: tekst(120),
  element: z.enum(IDY_ELEMENTOW),
  /** Zwykły projekt Strzemienia. */
  wzor: z.unknown(),
  parametry: z.record(zSymbol, zParametr),
  /** Które pole wzoru dostaje który parametr, także wzorem: `=2*L`. */
  dane: z.record(zSciezka, wartosc),
  /** Granice wyników. Belki z wynikiem poza nimi nikt nie dostaje. */
  dopuszczalne: z.record(zWielkosc, z.tuple([z.number(), z.number()])),
  pytania: z.array(zPytanie).max(LIMITY.pytan),
  typoweBledy: z.array(zBlad).max(LIMITY.bledow),
  zapis: z.strictObject({
    /** Litera siły poprzecznej na zajęciach. */
    poprzeczna: z.enum(['V', 'T']),
    /** Cyfr znaczących w kluczu. */
    cyfry: z.number().int().min(2).max(6),
  }),
  /** Od niego zależy kolejność wariantów. Losuje się raz, przy tworzeniu zadania. */
  ziarno: z.number().int().min(0).max(0xffffffff),
  /** Brak = plik wykładowcy, otwiera układanie. Jest = plik dla studenta, otwiera belkę o tym numerze albo pyta o numer. */
  student: z.strictObject({ numer: z.number().int().min(1).max(NAJWYZSZY_NUMER).optional() }).optional(),
  rozdane: z.array(z.unknown()).max(LIMITY.rozdan).optional(),
});

export type Parametr = z.infer<typeof zParametr>;
export type Pytanie = z.infer<typeof zPytanie>;
export type Zadanie = Omit<z.infer<typeof zPlik>, 'wzor' | 'rozdane'> & { wzor: DaneElementu };

const ILE_BELEK_PAMIETA = 16;

const wielkosciBelek = new Map<string, readonly Wielkosc[]>();

export function wielkosciZadania({ element, wzor }: Pick<Zadanie, 'element' | 'wzor'>): readonly Wielkosc[] {
  const belka = JSON.stringify([element, wzor]);
  const znane = wielkosciBelek.get(belka);

  if (znane) return znane;
  const policzone = ELEMENTY[element].wielkosci(wzor);
  const [najdawniejsza] = wielkosciBelek.keys();

  if (wielkosciBelek.size >= ILE_BELEK_PAMIETA && najdawniejsza !== undefined) wielkosciBelek.delete(najdawniejsza);
  wielkosciBelek.set(belka, policzone);

  return policzone;
}

export function wartosciParametru(p: Parametr): Wartosc[] {
  if (p.z) return p.z;
  return Array.from({ length: Math.floor((p.do! - p.od!) / p.co! + 1e-6) + 1 }, (_, i) => zaokraglij(p.od! + i * p.co!));
}

export const ileKombinacji = (parametry: Readonly<Record<string, Parametr>>): number => Object.values(parametry).reduce((s, p) => s * wartosciParametru(p).length, 1);

export type Wczytane = { ok: true; zadanie: Zadanie; rozdane: readonly Zadanie[] } | { ok: false; powod: string };

/** Odczyt pliku. Powód to jedno zdanie, które mówi, co jest nie tak i gdzie. */
export function zadanieZTekstu(tresc: string): Wczytane {
  if (tresc.length > LIMITY.znakow) return { ok: false, powod: 'Plik jest za duży na zadanie.' };
  const json = odczytajJson(z.unknown(), tresc);

  return json.ok ? zadanieZDanych(json.dane) : { ok: false, powod: 'To nie jest plik JSON.' };
}

/** To samo dla danych, które ktoś już rozpakował, na przykład z linku. */
export function zadanieZDanych(surowe: unknown): Wczytane {
  if (typeof surowe !== 'object' || surowe === null || odczytaj(surowe, 'format') !== 'strzemie-zadanie') return { ok: false, powod: 'To nie jest zadanie ze Strzemienia.' };
  const wersja = odczytaj(surowe, 'wersja');
  if (typeof wersja === 'number' && wersja > WERSJA) return { ok: false, powod: 'Zadanie pochodzi z nowszej wersji programu. Zaktualizuj Strzemię.' };
  const plik = zPlik.safeParse(surowe);
  if (!plik.success) return { ok: false, powod: opiszBlad(plik.error.issues[0]!, surowe) };
  const wzor = ELEMENTY[plik.data.element].zDane.safeParse(plik.data.wzor);
  if (!wzor.success) return { ok: false, powod: `Belka w zadaniu jest zapisana z błędem, pole ${wzor.error.issues[0]!.path.join('.') || 'wzor'}.` };
  const { rozdane: surowieRozdane = [], ...reszta } = plik.data;
  const zadanie: Zadanie = { ...reszta, wersja: WERSJA_BEZ_ROZDANYCH, wzor: wzor.data };
  const powod = sprzecznosc(zadanie);

  if (powod) return { ok: false, powod };
  const rozdane: Zadanie[] = [];

  for (const surowieRozdany of surowieRozdane) {
    const w = zadanieZDanych(surowieRozdany);

    if (!w.ok) return { ok: false, powod: `Rozdane wcześniej dane są zapisane z błędem. ${w.powod}` };
    rozdane.push(w.zadanie);
  }

  return { ok: true, zadanie, rozdane };
}

export const zapiszZadanie = (zadanie: Zadanie, rozdane: readonly Zadanie[] = []): string => JSON.stringify(rozdane.length === 0 ? zadanie : { ...zadanie, wersja: WERSJA, rozdane }, null, 2);

function opiszBlad({ path, code, message }: z.core.$ZodIssue, surowe: unknown): string {
  const miejsce = path.join('.') || 'plik';
  const nazwa = path[0] === 'parametry' && typeof path[1] === 'string' ? odczytaj(surowe, `parametry.${path[1]}.nazwa`) : undefined;
  return code === 'custom' ? `${typeof nazwa === 'string' ? nazwa.slice(0, 80) : miejsce}: ${message}` : `Brakujące lub błędne pole ${miejsce}.`;
}

/** Rzeczy, które osobno są poprawne, a razem nie. null = wszystko pasuje. */
export function sprzecznosc(zadanie: Zadanie): string | null {
  const { parametry, dane, pytania, dopuszczalne, typoweBledy } = zadanie;
  const nazwy = Object.keys(parametry);
  if (nazwy.length > LIMITY.parametrow) return `Zadanie ma ponad ${LIMITY.parametrow} zmiennych.`;
  if (Object.keys(dane).length > LIMITY.pol) return `Zadanie zmienia ponad ${LIMITY.pol} pól.`;
  if (ileKombinacji(parametry) > LIMITY.kombinacji) return 'Zakresy dają ponad miliard kombinacji. Zwiększ krok albo zmniejsz zakres.';
  try {
    const uzyte = new Set(Object.values(dane).flatMap(symbole));
    const nieznany = [...uzyte, ...typoweBledy.flatMap((b) => Object.values(b.zmiana).flatMap(symbole))].find((s) => !Object.hasOwn(parametry, s));
    if (nieznany) return `Wzór używa symbolu „${nieznany}”, którego nie ma wśród zmiennych.`;
    const zbedny = nazwy.find((s) => !uzyte.has(s));
    if (zbedny) return `Zmienna „${zbedny}” niczego w belce nie zmienia.`;
    const pierwsze: Wartosci = Object.fromEntries(nazwy.map((s) => [s, wartosciParametru(parametry[s]!)[0]!]));
    const obce = obcePole(zadanie, dane, pierwsze) ?? typoweBledy.map((b) => obcePole(zadanie, b.zmiana, pierwsze)).find((s) => s !== null);
    if (obce) return `Belka nie ma pola ${obce}.`;
  } catch (e) {
    if (e instanceof BladWzoru) return e.message;
    throw e;
  }
  if (new Set(pytania.map((p) => p.wielkosc)).size < pytania.length) return 'To samo pytanie jest w zadaniu dwa razy.';
  const znane = new Set(wielkosciZadania(zadanie).map((w) => w.id));
  const nieznana = [...pytania.map((p) => p.wielkosc), ...Object.keys(dopuszczalne)].find((w) => !znane.has(w));
  return nieznana ? `Tej belki nie można zapytać o „${nieznana}”.` : null;
}

/** Pole, którego element nie zna. Schemat odrzuca je po cichu, a wtedy zadanie wyglądałoby na dobre, tylko nic by się w nim nie zmieniało. */
function obcePole({ element, wzor }: Zadanie, zmiany: Readonly<Record<string, Wartosc>>, parametry: Wartosci): string | null {
  for (const [sciezka, zapis] of Object.entries(zmiany)) {
    const zmieniony = wstaw(wzor, { [sciezka]: zapis }, parametry);
    if (zmieniony === null) return sciezka;
    const wynik = ELEMENTY[element].zDane.safeParse(zmieniony);
    // Sama wartość bywa zła dopiero bez reszty zmian, na przykład koniec pręta poza jeszcze krótką belką. Pilnuje tego każdy wariant z osobna.
    if (wynik.success ? odczytaj(wynik.data, sciezka) !== wartoscPola(zapis, parametry) : odczytaj(wzor, sciezka) === undefined) return sciezka;
  }
  return null;
}

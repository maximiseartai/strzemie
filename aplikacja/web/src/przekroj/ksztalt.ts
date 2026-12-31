/** Zmiana kształtu i wymiarów przekroju. Każda funkcja zwraca przekrój, który przechodzi `zPrzekroj`. */
import {
  idKsztaltu, PRZEKROJE_DOMYSLNE, tenSamBeton, zPrzekroj, type IdKsztaltu, type Przekroj,
} from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';

export const NAZWA_KSZTALTU: Record<IdKsztaltu, string> = {
  prostokat: 'Prostokątny', teowy: 'Teowy', teowyOdwrocony: 'Teowy odwrócony', dwuteowy: 'Dwuteowy', skrzynkowy: 'Skrzynkowy', katowy: 'Kątowy', trapezowy: 'Trapezowy',
};

/** Skąd wzięły się wymiary po zmianie kształtu: z pola poprzedniego przekroju albo z tabeli typowych belek. */
export type Wymiary = 'beton' | 'typowe';

interface Pochodzenie {
  /** Przekrój, od którego zaczęło się przymierzanie kształtów. Powrót do jego kształtu przywraca go co do milimetra. */
  wzor: Przekroj;
  /** null = użytkownik zmienił wymiary ręcznie. */
  wymiary: Wymiary | null;
  komunikat: string | null;
}

/** Przekrój w projekcie się nie zmienia, tylko jest wymieniany na nowy, więc po referencji pamiętamy, jak powstał. Działa też po cofnięciu. */
const pochodzenia = new WeakMap<Przekroj, Pochodzenie>();

export const pochodzenie = (p: Przekroj): Pochodzenie | null => pochodzenia.get(p) ?? null;

function utworz(wzor: Przekroj, id: IdKsztaltu, wymiary: Wymiary): Przekroj {
  if (wymiary === 'beton' && idKsztaltu(wzor) === id) return wzor;
  const { przekroj, komunikat } = wymiary === 'beton' ? tenSamBeton(wzor, id) : { przekroj: { ...PRZEKROJE_DOMYSLNE[id] }, komunikat: null };
  pochodzenia.set(przekroj, { wzor, wymiary, komunikat });
  return przekroj;
}

/** Domyślnie tyle samo betonu, bo tylko wtedy widać skutek samego kształtu. */
export function nowyKsztalt(teraz: Przekroj, id: IdKsztaltu): Przekroj {
  if (idKsztaltu(teraz) === id) return teraz;
  const p = pochodzenia.get(teraz);
  return p?.wymiary ? utworz(p.wzor, id, p.wymiary) : utworz(teraz, id, 'beton');
}

/** Te same kształty, inne wymiary. Ma sens tylko po zmianie kształtu. */
export function przelaczWymiary(teraz: Przekroj, wymiary: Wymiary): Przekroj {
  const p = pochodzenia.get(teraz);
  return p ? utworz(p.wzor, idKsztaltu(teraz), wymiary) : teraz;
}

export type KluczWymiaru = 'b' | 'h' | 'bw' | 'bf' | 'hf' | 'bg' | 'hg' | 'bd' | 'hd' | 'skosG' | 'skosD' | 'tw' | 'tg' | 'td' | 'wspornik';

/** Granice, w których wymiar belki ma sens, mm. Zależności między wymiarami sprawdza `zPrzekroj`. */
const GRANICE: Record<KluczWymiaru, readonly [number, number]> = {
  b: [100, 3000], h: [100, 3000], bw: [80, 3000], bf: [100, 6000], hf: [40, 2900], bg: [100, 6000], hg: [40, 2900], bd: [100, 6000], hd: [40, 2900],
  skosG: [0, 1000], skosD: [0, 1000], tw: [80, 1400], tg: [40, 2900], td: [40, 2900], wspornik: [0, 3000],
};

type WymiaryPrzekroju = { readonly ksztalt: string } & Partial<Record<KluczWymiaru, number>>;

export function wymiar(p: Przekroj, klucz: KluczWymiaru): number {
  const wymiary: WymiaryPrzekroju = p;

  return wymagane(wymiary[klucz], `wymiar ${klucz}`);
}

/** W teowym `zPrzekroj` nie pilnuje proporcji, więc półka ustępuje środnikowi i wysokości. */
const dopasuj = (p: Przekroj): Przekroj => (p.ksztalt === 'teowy' ? { ...p, bf: Math.max(p.bf, p.bw), hf: Math.min(p.hf, p.h - 50) } : p);

export function granice(p: Przekroj, klucz: KluczWymiaru): readonly [number, number] {
  const [min, max] = GRANICE[klucz];
  if (p.ksztalt !== 'teowy') return [min, max];
  return klucz === 'hf' ? [min, p.h - 50] : klucz === 'bf' ? [p.bw, max] : [min, max];
}

export function zWymiarem(p: Przekroj, klucz: KluczWymiaru, wartosc: number): Przekroj {
  const nowy = dopasuj({ ...p, [klucz]: wartosc });
  const skad = pochodzenia.get(p);
  if (skad) pochodzenia.set(nowy, { wzor: skad.wzor, wymiary: null, komunikat: null });
  return nowy;
}

/** Komunikaty `zPrzekroj` przy wymiarach, których dotyczą. Pusta mapa = przekrój jest poprawny. */
export function bledyWymiarow(p: Przekroj): Map<string, string> {
  const wynik = zPrzekroj.safeParse(p);
  return new Map(wynik.success ? [] : wynik.error.issues.map((i) => [String(i.path[0]), i.message]));
}

/**
 * Wymiar po przeciągnięciu: najbliższy żądanemu, przy którym przekrój jest dalej poprawny, co `krok` mm.
 * Rysunek zatrzymuje się na granicy, zamiast pokazywać błąd pod palcem.
 */
export function przeciagnietyWymiar(p: Przekroj, klucz: KluczWymiaru, zadany: number, krok: number): number {
  const [min, max] = granice(p, klucz);
  const teraz = wymiar(p, klucz);
  const cel = Math.min(Math.max(Math.round(zadany / krok) * krok, min), max);
  const poprawny = (v: number) => bledyWymiarow(zWymiarem(p, klucz, v)).size === 0;
  if (poprawny(cel)) return cel;
  let [dobry, zly] = [0, Math.ceil(Math.abs(cel - teraz) / krok)];
  const miejsce = (i: number) => (i === 0 ? teraz : (cel > teraz ? Math.floor(teraz / krok) + i : Math.ceil(teraz / krok) - i) * krok);
  while (zly - dobry > 1) {
    const srodek = (dobry + zly) >> 1;
    if (poprawny(miejsce(srodek))) dobry = srodek;
    else zly = srodek;
  }
  return miejsce(dobry);
}

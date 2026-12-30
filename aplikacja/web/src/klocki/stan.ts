/**
 * Dowolny przekrój, który użytkownik układa. Nie należy do belki: ma własną historię cofania i zapisuje się sam w tej przeglądarce.
 */
import { create } from 'zustand';
import { zPrzekrojZKlockow, type Klocek, type PrzekrojZKlockow as Przekroj } from '@strzemie/silnik';
import { GOTOWE } from './uklad.ts';

export type Material = Przekroj['material'];
export const MATERIALY: Record<Exclude<Material['rodzaj'], 'wlasny'>, Material> = {
  stal: { rodzaj: 'stal', E: 210, nu: 0.3, f: 235 },
  drewno: { rodzaj: 'drewno', E: 11, nu: 0.3, f: 24 },
};

export type Spojrzenie = 'klocki' | 'rdzen' | 'naprezenia';
export type Hipoteza = 'huber' | 'treska';

interface StanKlockow {
  przekroj: Przekroj;
  przeszlosc: Przekroj[];
  przyszlosc: Przekroj[];
  gest: string | null;
  /** To, na co się patrzy. Nie cofa się. */
  zaznaczony: string | null;
  spojrzenie: Spojrzenie;
  hipoteza: Hipoteza;
}

const LIMIT_HISTORII = 200;
const KLUCZ = 'strzemie-przekroj';

const poczatkowy = (): Przekroj => ({
  klocki: GOTOWE[0]!.klocki(), sily: { N: 0, M: 2, Mbok: 0, V: 5, Vbok: 0 }, material: MATERIALY.stal, punkty: null, proba: null,
});

/** Uszkodzony zapis i brak dostępu do pamięci dają przekrój początkowy. */
function odczytaj(): Przekroj {
  try {
    const tekst = globalThis.localStorage?.getItem(KLUCZ);
    const wynik = tekst ? zPrzekrojZKlockow.safeParse(JSON.parse(tekst)) : null;
    return wynik?.success ? wynik.data : poczatkowy();
  } catch {
    return poczatkowy();
  }
}

export const useKlocki = create<StanKlockow>(() => ({
  przekroj: odczytaj(), przeszlosc: [], przyszlosc: [], gest: null, zaznaczony: null, spojrzenie: 'klocki', hipoteza: 'huber',
}));

let czeka: ReturnType<typeof setTimeout> | undefined;
useKlocki.subscribe((s, poprzedni) => {
  if (s.przekroj === poprzedni.przekroj) return;
  clearTimeout(czeka);
  czeka = setTimeout(() => {
    try {
      globalThis.localStorage?.setItem(KLUCZ, JSON.stringify(s.przekroj));
    } catch {
      // Pełna albo zablokowana pamięć przeglądarki. Przekrój dalej działa, tylko nie przetrwa zamknięcia karty.
    }
  }, 300);
});

/** Zmiany z tym samym `gest` tworzą jeden krok cofania. */
export function zmien(zmiana: (p: Przekroj) => Przekroj, gest: string | null = null): void {
  useKlocki.setState((s) => {
    const przekroj = zmiana(s.przekroj);
    if (przekroj === s.przekroj) return s;
    const dalej = gest !== null && gest === s.gest;
    return { przekroj, gest, przyszlosc: [], przeszlosc: dalej ? s.przeszlosc : [...s.przeszlosc, s.przekroj].slice(-LIMIT_HISTORII) };
  });
}
export const zmienKlocki = (zmiana: (k: Klocek[]) => Klocek[], gest: string | null = null): void =>
  zmien((p) => {
    const klocki = zmiana(p.klocki);
    // Punkty wybrane ręcznie należą do starego kształtu. Zostają, bo i tak rysują się na najbliższym materiale.
    return klocki === p.klocki ? p : { ...p, klocki };
  }, gest);
export const zakonczGest = (): void => useKlocki.setState((s) => (s.gest === null ? s : { gest: null }));

const poCofnieciu = (przekroj: Przekroj, zaznaczony: string | null) => ({ przekroj, gest: null, zaznaczony: przekroj.klocki.some((k) => k.id === zaznaczony) ? zaznaczony : null });

export const cofnij = (): void => useKlocki.setState((s) => {
  const poprzedni = s.przeszlosc.at(-1);
  return poprzedni ? { ...poCofnieciu(poprzedni, s.zaznaczony), przeszlosc: s.przeszlosc.slice(0, -1), przyszlosc: [s.przekroj, ...s.przyszlosc] } : s;
});
export const ponow = (): void => useKlocki.setState((s) => {
  const [nastepny, ...reszta] = s.przyszlosc;
  return nastepny ? { ...poCofnieciu(nastepny, s.zaznaczony), przeszlosc: [...s.przeszlosc, s.przekroj], przyszlosc: reszta } : s;
});

export const zaznacz = (zaznaczony: string | null): void => useKlocki.setState({ zaznaczony });
export function usun(id: string): void {
  zmienKlocki((k) => k.filter((q) => q.id !== id));
  zaznacz(null);
}

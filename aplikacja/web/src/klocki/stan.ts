/**
 * Dowolny przekrój, który użytkownik układa. Nie należy do belki: ma własną historię cofania i zapisuje się sam w tej przeglądarce.
 */
import { create } from 'zustand';
import { zPrzekrojZKlockow, type Klocek, type PrzekrojZKlockow as Przekroj, type SilyKlockow } from '@strzemie/silnik';
import { odczytajJson } from '@strzemie/silnik/granica';
import { zapisPoCiszy } from '../stan/zapis-po-ciszy.ts';
import { GOTOWE } from './uklad.ts';

export type Material = Przekroj['material'];
export const MATERIALY: Record<Exclude<Material['rodzaj'], 'wlasny'>, Material> = {
  stal: { rodzaj: 'stal', E: 210, nu: 0.3, f: 235 },
  drewno: { rodzaj: 'drewno', E: 11, nu: 0.3, f: 24 },
};

export type Spojrzenie = 'klocki' | 'rdzen' | 'naprezenia';
export type Hipoteza = 'huber' | 'treska';

export interface PretWPrzekroju {
  nazwa: string;
  od: string;
  dlugoscM: number;
  xM: number;
  sily: SilyKlockow;
  skad: string;
  jestNajgorsze: boolean;
  nieznanaWytrzymalosc: boolean;
  wMiejscu: (xM: number | null) => void;
}

interface StanKlockow {
  przekroj: Przekroj;
  przeszlosc: Przekroj[];
  przyszlosc: Przekroj[];
  gest: string | null;
  /** To, na co się patrzy. Nie cofa się. */
  zaznaczony: string | null;
  spojrzenie: Spojrzenie;
  hipoteza: Hipoteza;
  pret: PretWPrzekroju | null;
  odlozone: Pick<StanKlockow, 'przekroj' | 'przeszlosc' | 'przyszlosc' | 'spojrzenie' | 'zaznaczony'> | null;
}

const LIMIT_HISTORII = 200;
const KLUCZ = 'strzemie-przekroj';

const poczatkowy = (): Przekroj => ({
  klocki: GOTOWE[0]!.klocki(), sily: { N: 0, M: 2, Mbok: 0, V: 5, Vbok: 0 }, material: MATERIALY.stal, punkty: null, proba: null,
});

/** Uszkodzony zapis i brak dostępu do pamięci dają przekrój początkowy. */
function zapamietany(): Przekroj {
  try {
    const wynik = odczytajJson(zPrzekrojZKlockow, globalThis.localStorage.getItem(KLUCZ) ?? 'null');

    return wynik.ok ? wynik.dane : poczatkowy();
  } catch {
    return poczatkowy();
  }
}

export const useKlocki = create<StanKlockow>(() => ({
  przekroj: zapamietany(), przeszlosc: [], przyszlosc: [], gest: null, zaznaczony: null, spojrzenie: 'klocki', hipoteza: 'huber', pret: null, odlozone: null,
}));

const zapis = zapisPoCiszy<Przekroj>((przekroj) => {
  try {
    globalThis.localStorage?.setItem(KLUCZ, JSON.stringify(przekroj));
  } catch {
    // Pełna albo zablokowana pamięć przeglądarki. Przekrój dalej działa, tylko nie przetrwa zamknięcia karty.
  }
}, 300);

useKlocki.subscribe((s, poprzedni) => {
  if (s.przekroj !== poprzedni.przekroj && !s.pret && !poprzedni.pret) zapis.zaplanuj(s.przekroj);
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

export const pokazPret = (pret: PretWPrzekroju, przekroj: Przekroj): void => useKlocki.setState((s) => ({
  odlozone: s.odlozone ?? { przekroj: s.przekroj, przeszlosc: s.przeszlosc, przyszlosc: s.przyszlosc, spojrzenie: s.spojrzenie, zaznaczony: s.zaznaczony },
  pret, przekroj, przeszlosc: [], przyszlosc: [], gest: null, zaznaczony: null, spojrzenie: 'naprezenia',
}));

export function przestawPret(pret: PretWPrzekroju): void {
  zmien((p) => ({ ...p, sily: pret.sily, punkty: null }), 'miejsce');
  useKlocki.setState((s) => ({ pret: { ...pret, nieznanaWytrzymalosc: s.pret?.nieznanaWytrzymalosc ?? pret.nieznanaWytrzymalosc } }));
}

export const schowajPret = (): void => useKlocki.setState((s) => (s.odlozone ? { ...s.odlozone, pret: null, odlozone: null, gest: null } : { pret: null }));

export function zmienMaterial(zmiana: (m: Material) => Material, gest: string | null = null): void {
  const { f } = useKlocki.getState().przekroj.material;
  zmien((p) => ({ ...p, material: zmiana(p.material) }), gest);
  useKlocki.setState((s) => (s.pret?.nieznanaWytrzymalosc && (s.przekroj.material.f !== f || s.przekroj.material.rodzaj !== 'wlasny') ? { pret: { ...s.pret, nieznanaWytrzymalosc: false } } : s));
}

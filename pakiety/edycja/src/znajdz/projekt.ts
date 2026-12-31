/** Znaleziona belka jako projekt. Ten sam projekt sprawdza silnik i dostaje użytkownik, więc potwierdzenie dotyczy dokładnie tej belki. */
import { analizuj, wykazStali, type IdOddzialywania, type Projekt } from '@strzemie/silnik';
import type { WariantBelki, Zadanie } from '@strzemie/uproszczony';
import { kosztBelki, wariantNaProjekt } from '@strzemie/zestaw';

/** Zadanie dla szybkiego algorytmu i to, czego on nie zna, a co ma zostać w belce. */
export interface Zlecenie {
  zadanie: Zadanie;
  /** Rodzaj obciążenia zmiennego. */
  kategoria: IdOddzialywania;
  nazwa: string;
  srodowisko: Projekt['srodowisko'];
  /** Podpory i obciążenia bieżącej belki, gdy nikt ich nie zmienił i przegląd je obejmuje. null = belka dostaje obciążenia z zadania. */
  zostaje: Pick<Projekt, 'belka' | 'obciazenia'> | null;
}

export function naProjekt({ zadanie, kategoria, nazwa, srodowisko, zostaje }: Zlecenie, wariant: Pick<WariantBelki, 'belka'>): Projekt {
  return { ...wariantNaProjekt(zadanie, wariant, kategoria), nazwa, srodowisko, ...zostaje };
}

/** Zdanie silnika o belce, którą wybrał szybki algorytm. */
export interface Ocena {
  /** Nazwy warunków, których belka nie spełnia. Pusta lista = silnik potwierdza. */
  przekroczone: string[];
  /** Warunek najbliższy granicy. */
  najblizej: { nazwa: string; wytezenie: number };
  /** kg z wykazu stali, razem z odgięciami, i koszt z tą masą. */
  stal: number;
  koszt: number;
}

/** Warunki, które rosną z obciążeniem. Pozostałe mówią o samym kształcie i bywają blisko granicy w każdej belce. */
const GLOWNE = ['zginanie', 'scinanie', 'docisk', 'sgu-rysa', 'sgu-ugiecie-1'];

export function ocen(z: Zlecenie, wariant: WariantBelki): Ocena {
  const projekt = naProjekt(z, wariant);
  const wynik = analizuj(projekt);

  if (!wynik.ok) return { przekroczone: wynik.uwagi.map((u) => u.tresc), najblizej: { nazwa: '', wytezenie: Infinity }, stal: wariant.stal, koszt: wariant.koszt };
  const { sprawdzenia } = wynik.analiza;
  const stal = wykazStali(projekt, wynik).masa;
  const { nazwa, wytezenie } = sprawdzenia.filter((s) => GLOWNE.includes(s.id)).reduce((a, s) => (s.wytezenie > a.wytezenie ? s : a));

  return { przekroczone: sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => s.nazwa), najblizej: { nazwa, wytezenie }, stal, koszt: kosztBelki(projekt, stal, z.zadanie.ceny) };
}

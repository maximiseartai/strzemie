import { analizuj, wykazStali, type IdOddzialywania, type Projekt } from '@strzemie/silnik';
import type { WariantBelki, Zadanie } from '@strzemie/uproszczony';
import { kosztBelki, wariantNaProjekt } from '@strzemie/zestaw';

export interface Zlecenie {
  zadanie: Zadanie;
  kategoria: IdOddzialywania;
  nazwa: string;
  srodowisko: Projekt['srodowisko'];
  zostaje: Pick<Projekt, 'belka' | 'obciazenia'> | null;
}

export function naProjekt({ zadanie, kategoria, nazwa, srodowisko, zostaje }: Zlecenie, wariant: Pick<WariantBelki, 'belka'>): Projekt {
  return { ...wariantNaProjekt(zadanie, wariant, kategoria), nazwa, srodowisko, ...zostaje };
}

export interface Ocena {
  przekroczone: string[];
  najblizej: { nazwa: string; wytezenie: number };
  stal: number;
  koszt: number;
}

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

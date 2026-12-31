/** Wszystko, co ekran liczy z zadania. Każda funkcja jest czysta, a hooki tylko pilnują, żeby nie liczyć dwa razy tego samego. */
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Uwaga } from '@strzemie/silnik';
import { jestKratownica, ostrzezenia, osOdksztalcona, policzBezOstrzezen, policzUklad, type Policzony, type Uklad, type WynikUkladu } from '@strzemie/uklady';
import {
  dzialaPrzyczyna, kierunkiPunktu, odPrzyczyn, PRZYCZYNY, rodzajKierunku, symbole, sztywnoscPorownawcza, wedlugPrzyczyn, type Kierunek, type LiterySztywnosci, type Przyczyna, type Punkt,
} from '@strzemie/metody';
import type { BelkaAlboUklad } from '../stan/dokument.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useUklad } from '../stan/uklad.ts';
import { usePrzemieszczenia, type Przyczyny } from './stan.ts';
import { PRZYKLADY, zadanieZ, zlozUklad, type Zadanie } from './zadania.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Podstawa {
  zadanie: Zadanie;
  /** Układ z trzema przyczynami. */
  uklad: Uklad;
  wynik: WynikUkladu;
  uwagi: Uwaga[];
  /** Przyczyny, które w zadaniu są, i te, na które teraz patrzymy. */
  dostepne: Przyczyna[];
  przyczyny: Przyczyna[];
  wybrana: Przyczyny;
  kratownica: boolean;
  /** Sztywność, przez którą dzieli się wyniki, i jej litery. */
  EI: number;
  litery: LiterySztywnosci;
}

/** To, co jest otwarte w programie: belka albo konstrukcja z prętów. Pręt otwarty jak belka jest belką. */
export function useMoje(): BelkaAlboUklad {
  const projekt = useProjekt((s) => s.projekt);
  return useUklad((s) => (s.uklad && !s.pret ? s.uklad : null)) ?? projekt;
}

export function usePodstawa(): Podstawa {
  const moje = useMoje();
  const { zrodlo, kopia, zBelki, wybrana, sztywnosc } = usePrzemieszczenia(useShallow((s) => ({ zrodlo: s.zrodlo, kopia: s.kopia, zBelki: s.zBelki, wybrana: s.przyczyny, sztywnosc: symbole(s.oznaczenia).sztywnosc })));
  const zadanie = useMemo((): Zadanie => {
    // Kopia belki żyje tak długo jak belka, z której powstała.
    if (kopia && (zrodlo !== 'moja' || zBelki === moje)) return kopia;
    return zrodlo === 'moja' ? zadanieZ(moje) : { uklad: PRZYKLADY[zrodlo].uklad(), temperatury: null };
  }, [kopia, zBelki, zrodlo, moje]);
  const policzone = useMemo(() => {
    const uklad = wedlugPrzyczyn(zlozUklad(zadanie));
    const wynik = policzUklad(uklad);
    const kratownica = wynik.ok && jestKratownica(wynik);
    return { uklad, wynik, uwagi: ostrzezenia(wynik), kratownica, dostepne: PRZYCZYNY.filter((p) => dzialaPrzyczyna(uklad, p)), EI: sztywnoscPorownawcza(uklad) };
  }, [zadanie]);
  return useMemo(() => {
    const razem = wybrana === 'razem' || !policzone.dostepne.includes(wybrana);
    return { zadanie, ...policzone, litery: policzone.kratownica ? 'EA' : sztywnosc, wybrana: razem ? 'razem' : wybrana, przyczyny: razem ? policzone.dostepne : [wybrana] };
  }, [zadanie, policzone, wybrana, sztywnosc]);
}

/** Domyślny punkt wybiera się z zadania w stanie wyjściowym, więc nie ucieka, gdy ktoś zmienia dane. */
export function useStartowyPunkt(): ReturnType<typeof najdalej> | null {
  const moje = useMoje();
  const zrodlo = usePrzemieszczenia((s) => s.zrodlo);
  return useMemo(() => {
    const wynik = policzBezOstrzezen(wedlugPrzyczyn(zrodlo === 'moja' ? zadanieZ(moje).uklad : PRZYKLADY[zrodlo].uklad()));
    return wynik.ok ? najdalej(wynik) : null;
  }, [zrodlo, moje]);
}

interface NajdalejOdMiejsca {
  readonly d: number;
  readonly punkt: Punkt;
  readonly x: number;
  readonly y: number;
}

/** Miejsce, które od wszystkich przyczyn rusza się najbardziej, i składowa, która tam przeważa. */
export function najdalej(wynik: Policzony): { punkt: Punkt; kierunek: Kierunek } {
  const { stan } = odPrzyczyn(wynik, PRZYCZYNY);
  const { uklad } = wynik.model;
  let naj: NajdalejOdMiejsca = { d: -1, punkt: { wezel: wymagane(uklad.wezly[0], 'węzeł').id }, x: 0, y: 0 };
  const kratownica = jestKratownica(wynik);
  wynik.model.prety.forEach((p, nr) => {
    const t = osOdksztalcona(wynik, stan, nr, 10);
    for (let i = 0; i <= 10; i++) {
      const [x, y] = [wymagane(t[3 * i], 'wartość'), wymagane(t[3 * i + 1], 'wartość')];
      const koniec = i === 0 ? p.dane.od : i === 10 ? p.dane.do : null;
      if (kratownica && koniec === null) continue;
      // Równe przesunięcia rozstrzyga węzeł, bo tam zwykle pyta zadanie.
      const d = Math.hypot(x, y) * (koniec ? 1.02 : 1);
      if (d > naj.d) naj = { d, x, y, punkt: koniec ? { wezel: koniec } : { pret: p.dane.id, x: Math.round(((p.L * i) / 10) * 20) / 20 } };
    }
  });
  return { punkt: naj.punkt, kierunek: Math.abs(naj.x) > Math.abs(naj.y) ? 'poziomo' : 'pionowo' };
}

/** Wybrany punkt, o ile dalej jest w układzie, a jak nie, to najbardziej ruchliwy. */
export function wybranyPunkt(wynik: Policzony, punkt: Punkt | null, kierunek: Kierunek | null, startowy: ReturnType<typeof najdalej> | null): { punkt: Punkt; kierunek: Kierunek } {
  const { uklad } = wynik.model;
  const jest = punkt !== null && ('wezel' in punkt ? uklad.wezly.some((w) => w.id === punkt.wezel) : wynik.model.prety.some((p) => p.dane.id === punkt.pret && punkt.x <= p.L + 1e-6));
  const naj = startowy ?? najdalej(wynik);
  const p = jest ? punkt : naj.punkt;
  const mozliwe = kierunkiPunktu(uklad, p);
  // Kto patrzył na obrót, w przegubie dostaje obrót pierwszej strony, a poza nim znowu zwykły.
  const taSama = kierunek && (mozliwe.includes(kierunek) ? kierunek : mozliwe.find((k) => rodzajKierunku(k) === rodzajKierunku(kierunek)));
  return { punkt: p, kierunek: taSama ?? (mozliwe.includes(naj.kierunek) ? naj.kierunek : wymagane(mozliwe[0], 'możliwa wartość')) };
}

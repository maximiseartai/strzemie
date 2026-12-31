/** Przegląd i sprawdzanie poza wątkiem ekranu. Trwający przegląd dobiega do końca, a potem rusza najnowszy, więc przy ciąganiu wynik zmienia się na żywo. */
import { useEffect, useState } from 'react';
import { podziel, type WariantBelki } from '@strzemie/uproszczony';
import { kolejkaWatku } from '../stan/kolejka-watku.ts';
import type { Ocena, Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import type { Przekroj } from '@strzemie/edycja/znajdz/siatka';
import type { Kryterium, Wskazany } from './stan.ts';
import Sprawdzacz from './sprawdzacz.ts?worker&inline';
import Szukacz from './szukacz.ts?worker&inline';
import { klucz, najlepsze, type Punkt } from '@strzemie/edycja/znajdz/wybor';
import { wymagane } from '@strzemie/silnik/krotki';
import { zNaszegoWatku } from '../stan/watek.ts';

/** Wynik razem ze zleceniem, z którego powstał, żeby żadna liczba nie stała obok innego pytania. */
export interface Przeglad {
  zlecenie: Zlecenie;
  przekroje: Przekroj[];
  /** Od wysłania pierwszej porcji do odebrania ostatniej. */
  ms: number;
}

interface Zamowienie {
  zlecenie: Zlecenie;
  oddaj: (p: Przeglad | null) => void;
}

const PORCJE_NA_WATEK = 6;
/*
 * Wątki ruszają przy pierwszym przeglądzie, a nie razem z programem, bo silnik w kolejnym wątku spowalniał start każdej strony.
 * Ich kod jest w pliku tego widoku, więc działają też wtedy, gdy serwer się zatrzyma. Jeden rdzeń zostaje dla ekranu.
 */
let szukacze: Worker[] | null = null;
const uruchomSzukacze = (): Worker[] => Array.from({ length: Math.min(Math.max((navigator.hardwareConcurrency || 4) - 1, 1), 8) }, () => new Szukacz());
let trwa = false;
let nastepne: Zamowienie | null = null;

function zamow(z: Zamowienie): void {
  if (trwa) {
    nastepne = z;
    return;
  }
  trwa = true;
  const watki = (szukacze ??= uruchomSzukacze());
  const { zadanie } = z.zlecenie;
  const porcje = podziel(zadanie, watki.length * PORCJE_NA_WATEK).map((porcja, nr) => ({ porcja, nr }));
  const wyniki: Przekroj[][] = [];
  const start = performance.now();
  let zostalo = porcje.length;
  let blad = false;
  const nastepna = (w: Worker): void => {
    const p = porcje.shift();
    if (!p) return;
    w.onmessage = zNaszegoWatku<Przekroj[]>((przekroje) => {
      wyniki[p.nr] = przekroje;
      koniecPorcji(w);
    });
    w.onerror = () => {
      blad = true;
      koniecPorcji(w);
    };
    w.postMessage({ zadanie, porcja: p.porcja });
  };
  const koniecPorcji = (w: Worker): void => {
    zostalo--;
    nastepna(w);
    if (zostalo > 0) return;
    trwa = false;
    z.oddaj(blad ? null : { zlecenie: z.zlecenie, przekroje: wyniki.flat(), ms: performance.now() - start });
    if (nastepne) {
      const n = nastepne;
      nastepne = null;
      zamow(n);
    }
  };
  for (const w of watki) nastepna(w);
}

/** Ostatni gotowy przegląd. undefined = jeszcze żadnego nie ma, null = nie udał się. */
export function usePrzeglad(zlecenie: Zlecenie): Przeglad | null | undefined {
  const [gotowy, ustaw] = useState<Przeglad | null>();
  useEffect(() => zamow({ zlecenie, oddaj: ustaw }), [zlecenie]);
  return gotowy;
}

// ---------------------------------------------------------------- silnik

/** Ocena żyje tak długo, jak przegląd, z którego jest wariant. */
const oceny = new WeakMap<WariantBelki, Ocena>();
export const ocenaWariantu = (w: WariantBelki): Ocena | undefined => oceny.get(w);
export const odrzucona = ({ wariant }: Punkt): boolean => (oceny.get(wariant)?.przekroczone.length ?? 0) > 0;

interface DoOceny {
  zlecenie: Zlecenie;
  warianty: readonly WariantBelki[];
}

const sprawdzanie = kolejkaWatku<DoOceny, Ocena[]>(() => new Sprawdzacz());

const sprawdz = (zlecenie: Zlecenie, warianty: readonly WariantBelki[]): Promise<void> => new Promise((koniec, blad) => {
  sprawdzanie.zapytaj(Symbol('ocena belek'), { zlecenie, warianty }, (wynik) => {
    if (!wynik) return blad(new Error('Silnik nie sprawdził belek.'));

    wynik.forEach((o, nr) => oceny.set(wymagane(warianty[nr], 'wariant'), o));
    koniec();
  });
});

/** Punkty, z których wybieramy, i to, co ktoś wskazał. */
export interface DoUstalenia {
  przeglad: Przeglad;
  widoczne: Punkt[];
  kryterium: Kryterium;
  wskazany: Wskazany | null;
}

/** Wybór potwierdzony silnikiem. */
export interface Ustalone extends DoUstalenia {
  lista: Punkt[];
  odrzucone: Punkt[];
  /** Ile z widocznych belek sprawdził silnik. */
  sprawdzone: number;
  /** Belka, o której mówi odpowiedź: wskazana, a gdy nikt nic nie wskazał, pierwsza z listy. null = żadna nie wystarcza. */
  wybrana: Punkt | null;
}

/** Sprawdza silnikiem tyle belek, ile trzeba, żeby brzeg i lista składały się tylko z potwierdzonych. */
async function ustal(d: DoUstalenia): Promise<Ustalone> {
  const wskazana = d.widoczne.find((p) => klucz(p) === d.wskazany);
  for (;;) {
    const { lista, odrzucone, nieznane } = najlepsze(d.widoczne, d.kryterium, ocenaWariantu);
    if (wskazana && !ocenaWariantu(wskazana.wariant)) nieznane.push(wskazana);
    if (nieznane.length === 0) {
      // Masa z wykazu stali różni się trochę od szacunku, więc dopiero ona ustala kolejność.
      const wartosc = ({ wariant }: Punkt): number => wymagane(ocenaWariantu(wariant), 'ocena wariantu')[d.kryterium === 'stal' ? 'stal' : 'koszt'];
      lista.sort((a, b) => (d.kryterium === 'wysokosc' ? a.h - b.h : 0) || wartosc(a) - wartosc(b));
      return { ...d, lista, odrzucone, sprawdzone: d.widoczne.filter((p) => ocenaWariantu(p.wariant)).length, wybrana: wskazana ?? lista[0] ?? null };
    }
    await sprawdz(d.przeglad.zlecenie, nieznane.map((p) => p.wariant));
  }
}

let ustalanie = false;
let potem: (() => Promise<void>) | null = null;

/** Ostatni ustalony wybór. Każde ustalanie dobiega do końca, a potem rusza najnowsze. */
export function useUstalone(d: DoUstalenia | null): Ustalone | null {
  const [ustalone, ustaw] = useState<Ustalone | null>(null);
  useEffect(() => {
    if (!d) return;
    potem = () => ustal(d).then(ustaw);
    if (!ustalanie) void ustalajKolejne();
  }, [d]);
  return ustalone;
}

async function ustalajKolejne(): Promise<void> {
  ustalanie = true;
  while (potem) {
    const teraz = potem;
    potem = null;
    // Nieudane sprawdzenie zostawia poprzedni wybór. Następna zmiana próbuje od nowa.
    await teraz().catch(() => undefined);
  }
  ustalanie = false;
}

/**
 * Ostatni gotowy wynik. Przy przeciąganiu liczy się zawsze najnowszy kształt, a pośrednie przepadają: na ekranie stoi wtedy poprzedni obraz,
 * a obrys idzie za ręką bez czekania.
 */
import { useEffect, useMemo, useRef } from 'react';
import { create } from '../stan/magazyn.ts';
import {
  mnoznikiTeraz, poleNaprezen, policzKratowniceWKombinacjach, szukacz, type Kratownica, type PoleNaprezen, type PoliczonaKratownica, type Powierzchnia, type Punkt, type Szukacz, type NaSiatce, type Tarcza,
} from '@strzemie/powierzchnie';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { useWidok } from '../stan/widok.ts';
import { jestPoliczone, maDuzoPrzypadkow, type Podpowiedz, type Policzone, type Wynik, type WynikTarczy, type Zlecenie } from '@strzemie/edycja/powierzchnia-wynik';
import { dodajPretKratownicy } from '@strzemie/edycja/powierzchnia';
import { kolejkaKawalkow, useWynikZWatku, type Odpowiedz } from '../stan/kolejka-watku.ts';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import type { Oddane, Praca, UmowaPowierzchni } from './pracownik.ts';
import Pracownik from './pracownik.ts?worker&inline';
import { useEkran } from './stan.ts';
import { wPare, wymagane } from '@strzemie/silnik/krotki';

export interface StanWyniku {
  /** null = jeszcze nic nie policzono. */
  wynik: Wynik | null;
  /** Ostatni wynik ściany albo płyty, która stoi. Rysuje się go blado, gdy bieżąca nie stoi. */
  dobry: Policzone | null;
  /** Ostatnia podpowiedź i ściana, dla której powstała. */
  podpowiedz: { z: Tarcza; wynik: Podpowiedz } | null;
  /** Obecnego kształtu nie udało się policzyć. `wynik` jest wtedy pusty albo ma tylko obraz, bez prętów. */
  nieudany: PowodPorazki | null;
  /** Ściana, dla której nie udało się poszukać kratownicy. */
  bezPodpowiedzi: { readonly z: Tarcza; readonly powod: PowodPorazki } | null;
}
const PUSTY: StanWyniku = { wynik: null, dobry: null, podpowiedz: null, nieudany: null, bezPodpowiedzi: null };
export const useWynik = create<StanWyniku>(() => PUSTY);

/** Zmieniła się sama kratownica albo nazwa, więc naprężenia są te same. */
function taSamaBryla(a: Powierzchnia, b: Powierzchnia): boolean {
  if (a === b) return true;
  const [x, y] = wPare([a, b], (p) => new Map<string, unknown>(Object.entries(p).filter(([klucz]) => klucz !== 'kratownica' && klucz !== 'nazwa')));

  return [...x.keys(), ...y.keys()].every((klucz) => x.get(klucz) === y.get(klucz));
}

const EKRAN = Symbol('ściana albo płyta na ekranie');

const obrazy = kolejkaKawalkow<UmowaPowierzchni>(() => new Pracownik(), (_, oddane) => oddane, {
  gdyNiktNieCzeka: (p) => (p.co === 'obraz' && !p.zlecenie.wReku && maDuzoPrzypadkow(p.zlecenie.powierzchnia) ? 'zatrzymajWatek' : 'doliczDoKonca'),
});

const kratownice = kolejkaKawalkow<UmowaPowierzchni>(() => new Pracownik(), (_, oddane) => oddane);

const szczyty = kolejkaKawalkow<UmowaPowierzchni>(() => new Pracownik(), (_, oddane) => oddane, { gdyNiktNieCzeka: () => 'zatrzymajWatek' });

/** Dłużej niż tyle klatka nie może trwać, ms. Wolniejszy komputer dostaje w trakcie ciągnięcia rzadszą siatkę. */
const ZA_DLUGO = 45;
const RZADKO = 0.6;
let rzadziej = false;

function przyjmijObraz({ wReku, gestosc }: Zlecenie, odpowiedz: Odpowiedz<Oddane>): void {
  const { wynik: oddane } = odpowiedz;
  const obraz = oddane?.co === 'obraz' ? oddane : null;

  if (!obraz || odpowiedz.stan === 'nieudane') {
    const wynik = obraz?.wynik ?? null;

    return useWynik.setState({ wynik, dobry: jestPoliczone(wynik) ? wynik : null, nieudany: odpowiedz.stan === 'nieudane' ? odpowiedz.powod : 'awaria' });
  }

  // Pierwszy wynik po starcie trwa kilka razy dłużej, bo przeglądarka dopiero tłumaczy kod, więc o niczym nie świadczy.
  if (wReku && useWynik.getState().wynik) rzadziej = obraz.ms > (gestosc < 1 ? ZA_DLUGO / 2 : ZA_DLUGO);
  useWynik.setState((s) => ({ wynik: obraz.wynik, dobry: jestPoliczone(obraz.wynik) ? obraz.wynik : s.dobry, nieudany: null }));
}

const szukajKratownicy = (z: Tarcza): void => kratownice.zapytaj(EKRAN, { co: 'podpowiedz', powierzchnia: z }, (o) => {
  useWynik.setState(o.wynik?.co === 'podpowiedz' ? { podpowiedz: { z, wynik: o.wynik.wynik }, bezPodpowiedzi: null } : { bezPodpowiedzi: { z, powod: o.stan === 'nieudane' ? o.powod : 'awaria' } });
});

/** Zleca obliczenia przy każdej zmianie. Wywołuje to raz ekran. */
export function useLiczenie(): void {
  const p = usePowierzchnia((s) => s.powierzchnia);
  const sesja = usePowierzchnia((s) => s.sesja);
  const wReku = usePowierzchnia((s) => s.gest !== null);
  // Obliczenia opisują kratownicę także wtedy, gdy na rysunku płyną nitki.
  const wObliczeniach = useWidok((s) => s.widok === 'obliczenia');
  const kratownica = useEkran((s) => s.pokaz === 'kratownica' || s.wOpisie) || wObliczeniach;
  const zlecone = useRef<Zlecenie | null>(null);
  useEffect(() => {
    zlecone.current = null;
    useWynik.setState(PUSTY);

    return () => {
      obrazy.odwolaj(EKRAN);
      kratownice.odwolaj(EKRAN);
    };
  }, [sesja]);
  useEffect(() => {
    if (!p || p.obrys.length === 0) return;
    const poprzednie = zlecone.current;
    // Ciągnięty węzeł kratownicy nie zmienia naprężeń, więc nie ma czego liczyć od nowa.
    if (poprzednie && !poprzednie.wReku && poprzednie.kratownica === kratownica && taSamaBryla(poprzednie.powierzchnia, p)) return;
    const { dobry } = useWynik.getState();
    const kombinacje = wReku && dobry?.praca === 'tarcza' && dobry.dokument.przypadki === p.przypadki ? dobry.kombinacje : null;
    const zlecenie = { powierzchnia: p, wReku, gestosc: wReku && rzadziej ? RZADKO : 1, kratownica, kombinacje };
    zlecone.current = zlecenie;
    if (useWynik.getState().nieudany) useWynik.setState({ wynik: null, dobry: null, nieudany: null });
    obrazy.zapytaj(EKRAN, { co: 'obraz', zlecenie }, (odpowiedz) => przyjmijObraz(zlecenie, odpowiedz));
  }, [p, wReku, kratownica, sesja]);
  const maPodpowiedz = useWynik((s) => s.podpowiedz !== null && p !== null && taSamaBryla(s.podpowiedz.z, p));
  useEffect(() => { if (kratownica && !wReku && !maPodpowiedz && p?.praca === 'tarcza' && p.obrys.length > 0 && p.podpory.length > 0) szukajKratownicy(p); }, [p, wReku, kratownica, maPodpowiedz]);
}

// ---------------------------------------------------------------- z wyniku

const pola = new WeakMap<Float64Array, PoleNaprezen>();
/** Naprężenia w dowolnym punkcie. Szukanie trójkąta przygotowuje się raz na wynik. */
export function pole(w: WynikTarczy, naprezenia: Float64Array): PoleNaprezen {
  let f = pola.get(naprezenia);
  if (!f) pola.set(naprezenia, (f = poleNaprezen({ siatka: w.siatka }, { naprezenia }, znajdz(w))));
  return f;
}
const szukacze = new WeakMap<Policzone, Szukacz>();
export function znajdz(w: Policzone): Szukacz {
  let s = szukacze.get(w);
  if (!s) szukacze.set(w, (s = szukacz(w.siatka)));
  return s;
}

/** Podpowiedź dla tej ściany. `undefined` = jeszcze jej nie ma, `null` = nie da się jej ułożyć. */
export function podpowiedzDla(p: Powierzchnia | null): Podpowiedz | undefined {
  const { podpowiedz } = useWynik.getState();
  return p && podpowiedz && taSamaBryla(podpowiedz.z, p) ? podpowiedz.wynik : undefined;
}
export function kratownicyNieZnaleziono(p: Powierzchnia): PowodPorazki | null {
  const { bezPodpowiedzi } = useWynik.getState();

  return bezPodpowiedzi && taSamaBryla(bezPodpowiedzi.z, p) ? bezPodpowiedzi.powod : null;
}
/** Kratownica z dokumentu, a gdy nikt jej jeszcze nie poprawił, podpowiedź. Kto rysuje ją na ekranie, czyta też `useWynik`, żeby się odświeżyć. */
export const kratownicaNaEkranie = (p: Powierzchnia | null): Kratownica | null => (p?.praca !== 'tarcza' ? null : (p.kratownica ?? podpowiedzDla(p)?.kratownica ?? null));

let ostatnia: { p: Powierzchnia; k: Kratownica; w: WynikTarczy; wynik: PoliczonaKratownica } | null = null;
/** Siły w prętach liczą się wprost, bez wątku, więc za ciągniętym węzłem idą w tej samej klatce. */
export function policzonaKratownica(p: Powierzchnia, k: Kratownica, w: WynikTarczy): PoliczonaKratownica | null {
  if (p.praca !== 'tarcza') return null;
  if (ostatnia?.p === p && ostatnia.k === k && ostatnia.w === w) return ostatnia.wynik;
  // Zaraz po dodaniu obciążenia wynik jest jeszcze sprzed niego.
  const aktualny = w.dokument.przypadki.length === p.przypadki.length;
  const wynik = policzKratowniceWKombinacjach(p, aktualny ? w.kombinacje : [mnoznikiTeraz(p)], k, aktualny ? w.odPrzypadkow?.map((s) => pole(w, s)) : null);
  ostatnia = { p, k, w, wynik };
  return wynik;
}

/** Jeden pręt, z którym kratownica wraca do równowagi, z wszystkich możliwych ten, przy którym potrzeba najmniej stali. `null` = jeden nie wystarczy. */
export function pretDoRownowagi(p: Tarcza, k: Kratownica, w: WynikTarczy): Kratownica['prety'][number] | null {
  let naj: { pret: Kratownica['prety'][number]; masa: number } | null = null;
  const nieStoi = policzonaKratownica(p, k, w)?.nieStoi;
  const kombinacje = [wymagane(w.kombinacje[0], 'kombinacja'), ...(nieStoi ? [nieStoi] : [])];
  for (const [i, a] of k.wezly.entries()) for (const b of k.wezly.slice(i + 1)) {
    const z = dodajPretKratownicy(k, a.id, b.id);
    if (z === k) continue;
    const q = policzKratowniceWKombinacjach(p, kombinacje, z);
    const pret = wymagane(z.prety.at(-1), 'pręt');
    const wBetonie = !q.uwagi.some((u) => u.pole === `kratownica.prety.${z.prety.length - 1}`);
    if (q.wRownowadze && q.nieStoi === null && wBetonie && (!naj || q.masaSciagow < naj.masa)) naj = { pret, masa: q.masaSciagow };
  }
  return naj?.pret ?? null;
}

// ---------------------------------------------------------------- szczyt pod siłą

/** Od rzadkiej do gęstej. Każda następna ma cztery razy więcej trójkątów. */
export const SIATKI = [0.5, 1, 2] as const;

export interface Szczyty {
  readonly wartosci: readonly NaSiatce[];
  readonly nieudane: PowodPorazki | null;
}

/** Ta sama liczba na trzech siatkach. Przychodzą po jednej, bo gęsta liczy się dłużej. Gdy siła jest w ręku, zostają ostatnie. */
export function useSzczyt(p: Powierzchnia, miejsce: Punkt | null): Szczyty {
  const [x, y] = [miejsce?.x, miejsce?.y];
  const pytanie = useMemo((): Praca | null => (x === undefined || y === undefined ? null : { co: 'szczyt', powierzchnia: p, miejsce: { x, y }, gestosci: SIATKI }), [p, x, y]);
  const gotowe = useWynikZWatku(szczyty, pytanie);
  const swoje = pytanie === null || gotowe?.pytanie === pytanie ? gotowe : null;

  return { wartosci: swoje?.wynik?.co === 'szczyt' ? swoje.wynik.wartosci : [], nieudane: swoje?.stan === 'nieudane' ? swoje.powod : null };
}

/**
 * Ostatni gotowy wynik. Przy przeciąganiu liczy się zawsze najnowszy kształt, a pośrednie przepadają: na ekranie stoi wtedy poprzedni obraz,
 * a obrys idzie za ręką bez czekania.
 */
import { useEffect, useRef, useState } from 'react';
import { create } from '../stan/magazyn.ts';
import {
  mnoznikiTeraz, poleNaprezen, policzKratowniceWKombinacjach, szukacz, type Kratownica, type PoleNaprezen, type PoliczonaKratownica, type Powierzchnia, type Punkt, type Szukacz, type Tarcza, type WartoscNaSiatce,
} from '@strzemie/powierzchnie';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { useWidok } from '../stan/widok.ts';
import { jestPoliczone, maDuzoPrzypadkow, type Podpowiedz, type Policzone, type Wynik, type WynikTarczy, type Zlecenie } from '@strzemie/edycja/powierzchnia-wynik';
import { dodajPretKratownicy } from '@strzemie/edycja/powierzchnia';
import type { Oddane, Praca } from './pracownik.ts';
import Pracownik from './pracownik.ts?worker&inline';
import { useEkran } from './stan.ts';
import { wPare, wymagane } from '@strzemie/silnik/krotki';
import { zNaszegoWatku } from '../stan/watek.ts';

interface StanWyniku {
  /** null = jeszcze nic nie policzono. */
  wynik: Wynik | null;
  /** Ostatni wynik ściany albo płyty, która stoi. Rysuje się go blado, gdy bieżąca nie stoi. */
  dobry: Policzone | null;
  /** Ostatnia podpowiedź i ściana, dla której powstała. */
  podpowiedz: { z: Tarcza; wynik: Podpowiedz } | null;
}
const PUSTY: StanWyniku = { wynik: null, dobry: null, podpowiedz: null };
export const useWynik = create<StanWyniku>(() => PUSTY);

/** Zmieniła się sama kratownica albo nazwa, więc naprężenia są te same. */
function taSamaBryla(a: Powierzchnia, b: Powierzchnia): boolean {
  if (a === b) return true;
  const [x, y] = wPare([a, b], (p) => new Map<string, unknown>(Object.entries(p).filter(([klucz]) => klucz !== 'kratownica' && klucz !== 'nazwa')));

  return [...x.keys(), ...y.keys()].every((klucz) => x.get(klucz) === y.get(klucz));
}

/** Wątek, który liczy zawsze najnowsze zlecenie. Pośrednie przepadają. @param dlugie zlecenie, na którego koniec nowe nie czeka, tylko je przerywa */
function kolejka<Z>(praca: (z: Z) => Praca, odbierz: (z: Z, o: Oddane) => void, dlugie: (z: Z) => boolean = () => false): (z: Z) => void {
  let watek: Worker | null = null;
  let [trwa, nastepne]: [Z | null, Z | null] = [null, null];
  const wyslij = (z: Z): void => {
    if (trwa !== null && dlugie(trwa)) {
      watek?.terminate();
      [watek, trwa] = [null, null];
    }
    if (trwa !== null) {
      nastepne = z;
      return;
    }
    if (!watek) {
      watek = new Pracownik();
      const dalej = () => {
        const n = nastepne;
        [trwa, nastepne] = [null, null];
        if (n !== null) wyslij(n);
      };
      watek.onmessage = zNaszegoWatku<Oddane>((oddane) => {
        if (trwa !== null && usePowierzchnia.getState().powierzchnia) odbierz(trwa, oddane);
        if (!(oddane.co === 'obraz' && oddane.dalej)) dalej();
      });
      watek.onerror = dalej;
    }
    trwa = z;
    watek.postMessage(praca(z));
  };
  return wyslij;
}

/** Dłużej niż tyle klatka nie może trwać, ms. Wolniejszy komputer dostaje w trakcie ciągnięcia rzadszą siatkę. */
const ZA_DLUGO = 45;
const RZADKO = 0.6;
let rzadziej = false;

const liczObraz = kolejka<Zlecenie>((zlecenie) => ({ co: 'obraz', zlecenie }), (z, o) => {
  if (o.co !== 'obraz') return;
  // Pierwszy wynik po starcie trwa kilka razy dłużej, bo przeglądarka dopiero tłumaczy kod, więc o niczym nie świadczy.
  if (z.wReku && useWynik.getState().wynik) rzadziej = o.ms > (z.gestosc < 1 ? ZA_DLUGO / 2 : ZA_DLUGO);
  useWynik.setState((s) => ({ wynik: o.wynik, dobry: jestPoliczone(o.wynik) ? o.wynik : s.dobry }));
}, (z) => !z.wReku && maDuzoPrzypadkow(z.powierzchnia));
const szukajKratownicy = kolejka<Tarcza>((powierzchnia) => ({ co: 'podpowiedz', powierzchnia }), (z, o) => { if (o.co === 'podpowiedz') useWynik.setState({ podpowiedz: { z, wynik: o.wynik } }); });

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
    liczObraz(zlecenie);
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

/** Ta sama liczba na trzech siatkach. Przychodzą po jednej, bo gęsta liczy się dłużej. null = jeszcze jej nie ma. */
export function useSzczyt(p: Powierzchnia, miejsce: Punkt | null): readonly (WartoscNaSiatce | null)[] {
  const [wartosci, ustaw] = useState<readonly (WartoscNaSiatce | null)[]>([]);
  const [x, y] = [miejsce?.x, miejsce?.y];
  useEffect(() => {
    if (x === undefined || y === undefined) return;
    ustaw([]);
    // Osobny wątek kończy się razem z pytaniem, więc niczyja stara odpowiedź nie przyjdzie później.
    const w = new Pracownik();
    w.onmessage = zNaszegoWatku<Oddane>((oddane) => { if (oddane.co === 'szczyt') ustaw((v) => [...v, oddane.wynik?.[0] ?? null]); });
    for (const gestosc of SIATKI) w.postMessage({ co: 'szczyt', powierzchnia: p, miejsce: { x, y }, gestosc } satisfies Praca);
    return () => w.terminate();
  }, [p, x, y]);
  return wartosci;
}

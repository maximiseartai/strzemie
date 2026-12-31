/**
 * Przekrój w użytkowaniu, gdy zgina się w dwóch płaszczyznach albo ma siłę podłużną: czy pękł, jak się odkształca i jak bardzo jest
 * wygięty między rysami. Uogólnia `odpowiedz.ts` na płaszczyznę odkształceń: bez momentu w bok i bez siły podłużnej daje to samo.
 */
import type { Model, Sekcja } from '../model.ts';
import {
  odSil, podatnosc, szukajRownowagi, type Obciazenie, type Odksztalcenia, type PrawoDoCalek, type PrzekrojUkosny, type Rozwiazanie,
} from '../przekroj/ukosnie.ts';
import { fcd } from '../sgn/wspolne.ts';
import { przekrojUkosny } from '../sgn/ukosnie.ts';
import { zeta } from './krzywizna.ts';
import { alfaPrawa, prawaMaterialow, type PrawoMaterialu } from './odpowiedz.ts';
import { GRANICA_PELZANIA, mnoznikPelzania } from './reologia.ts';
import type { PrawoStali } from './rownowaga.ts';
import { zKropka } from '../zapis.ts';

/** To samo prawo betonu, co w `prawaMaterialow`, zapisane liczbami do całek. */
function prawoDoCalek(model: Model, prawo: PrawoMaterialu): PrawoDoCalek {
  const { epsC2, n, fcm, Ecm, epsC1, epsCu1 } = model.beton;
  switch (prawo.rodzaj) {
    case 'liniowe':
      return { rodzaj: 'liniowe', E: model.stal.Es / prawo.alfaE };
    case 'obliczeniowe':
      return { rodzaj: 'parabola', fcd: fcd(model), epsC2, n };
    case 'srednie':
      return { rodzaj: 'nieliniowe', fcm, Ecm, epsC1, epsCu1 };
    default:
      return prawo satisfies never;
  }
}

/** Sztywność przekroju, w którym pracuje cały beton: tak samo ułożona jak wynik `stanRownowagi`. */
function sztywnoscCalego(p: PrzekrojUkosny, Ec: number, Es: number): Float64Array {
  const s = Float64Array.of(Ec * p.A, 0, 0, Ec * p.I, Ec * p.D, Ec * p.Ibok);
  // Pręt zastępuje beton, więc dokłada tylko nadwyżkę sztywności.
  for (const { y, z, As } of p.prety) {
    const g = (Es - Ec) * As;
    [1, y, z, y * y, y * z, z * z].forEach((w, i) => { s[i]! += g * w; });
  }
  return s;
}

export interface StanUkosny extends Odksztalcenia {
  zarysowany: boolean;
  /**
   * Ile razy naprężenie rozciągające w najgorszym narożu przekracza wytrzymałość betonu, z największego obciążenia w historii.
   * Przy samym zginaniu to stosunek momentu do momentu rysującego.
   */
  rysowanie: number;
  /** Prawda, gdy przekrój nie przenosi podanego obciążenia. Pokazujemy wtedy ostatni stan, który przenosi. */
  przeciazony: boolean;
  /** Sztywność w rysie. null = przekrój cały albo bez prętów. */
  sztywnosc: Float64Array | null;
}

/**
 * Naprężenie rozciągające w każdym wierzchołku od jednostkowej siły i jednostkowych momentów, zanim beton pęknie: po trzy liczby.
 * Rysa powstaje zaraz po obciążeniu, więc o pękaniu decyduje moduł bez pełzania.
 */
export function wplywyNaNaroza(model: Model, p: PrzekrojUkosny): [number, number, number][] {
  const trzymana = model.przestrzen!.trzymana;
  const { Ecm } = model.beton;
  const f = podatnosc(sztywnoscCalego(p, Ecm, model.stal.Es), trzymana);
  const jednostkowe = ([[1, 0, 0], [0, -1, 0], [0, 0, 1]] as const).map(([N, Sy, Sz]) => odSil(f, N, Sy, Sz));
  const { wierzcholki: w } = p;
  return Array.from({ length: w.length / 2 }, (_, i) =>
    jednostkowe.map((j) => Ecm * (j.e0 + j.ky * w[2 * i]! + j.kz * w[2 * i + 1]!)) as [number, number, number]);
}

export interface PrzekrojUzytkowy {
  p: PrzekrojUkosny;
  Ec: number;
  stal: PrawoStali;
  /** Naprężenie w betonie przy danym odkształceniu, MPa. */
  sigmaBetonu(eps: number, zarysowany: boolean): number;
  /** Naprężenie rozciągające w najgorszym narożu względem wytrzymałości, w chwili pękania. Obciążenie w N i Nmm. */
  rysowanie(o: Obciazenie): number;
  /**
   * @param dawne rysowanie z historii  @param start stan, od którego zaczyna się szukanie
   * @param zarysowany gdy podane, zastępuje rozstrzygnięcie, czy przekrój pękł
   */
  stan(o: Obciazenie, dawne: number, start: Odksztalcenia | null, zarysowany?: boolean): StanUkosny;
  /** Stan pod trochę innym obciążeniem niż `blisko`. null = przekrój go nie przenosi, a szukanie, ile przeniesie, nie jest tu potrzebne. */
  obok(o: Obciazenie, dawne: number, blisko: StanUkosny): StanUkosny | null;
  /** Ten sam przekrój pod tym samym obciążeniem, ale z inną historią. */
  zHistoria(o: Obciazenie, gotowy: StanUkosny, dawne: number): StanUkosny | null;
  /** Średnia krzywizna, 1/mm: w pionie i w bok. */
  krzywizna(o: Obciazenie, s: StanUkosny, warunki: { beta: number; epsCs: number }): { pion: number; bok: number };
  /** O ile rosną obie krzywizny, gdy moment w tej samej płaszczyźnie rośnie o 1 Nmm, a rysy zostają, 1/(N·mm²). */
  podatnosc(s: StanUkosny, beta: number): { pion: number; bok: number };
}

interface Zapamietany<T> {
  o: Obciazenie;
  stan: T;
}

/** Przez ile pomnożyć `o`, żeby dostać `q`. null = kierunki są różne. */
function tenSamKierunek(o: Obciazenie, q: Obciazenie): number | null {
  const [a, b] = [Math.abs(o.M) + Math.abs(o.Mbok), Math.abs(q.M) + Math.abs(q.Mbok)];
  if (a === 0 || b === 0) return null;
  const c = b / a;
  // Siła podłużna razy 100 mm jest tego samego rzędu co moment.
  return Math.abs(o.M * c - q.M) + Math.abs(o.Mbok * c - q.Mbok) + 100 * Math.abs(o.N * c - q.N) <= 1e-9 * b ? c : null;
}

/** Po tylu połowieniach mnożnik obciążenia, które przekrój jeszcze przenosi, jest dokładny do jednej milionowej. */
const POLOWIENIA = 20;

export function przekrojUzytkowy(model: Model, sekcja: Sekcja, prawo: PrawoMaterialu): PrzekrojUzytkowy {
  const p = przekrojUkosny(model, sekcja);
  const trzymana = model.przestrzen!.trzymana;
  const { Es } = model.stal;
  const Ec = Es / alfaPrawa(model, prawo);
  const { beton, stal } = prawaMaterialow(model, prawo);
  const caly = podatnosc(sztywnoscCalego(p, Ec, Es), trzymana);
  const szukaj = szukajRownowagi(p, prawoDoCalek(model, prawo), stal, trzymana);
  const wplywy = wplywyNaNaroza(model, p);
  const wFazieI = (o: Obciazenie): Odksztalcenia => odSil(caly, o.N, -o.M, trzymana ? 0 : o.Mbok);
  const razy = (o: Obciazenie, c: number): Obciazenie => ({ N: o.N * c, M: o.M * c, Mbok: o.Mbok * c });
  const { wierzcholki, prety } = p;
  const najbardziejRozciagany = (o: Odksztalcenia): number => {
    let naj = -Infinity;
    for (const q of prety) naj = Math.max(naj, o.e0 + o.ky * q.y + o.kz * q.z);
    return naj;
  };
  /** Czy beton się nie zmiażdżył ani pręt nie zerwał. Równowaga istnieje też dalej, ale przekroju już wtedy nie ma. */
  const wGranicach = (o: Odksztalcenia): boolean => {
    let skrocenie = 0;
    for (let i = 0; i < wierzcholki.length; i += 2) skrocenie = Math.max(skrocenie, -(o.e0 + o.ky * wierzcholki[i]! + o.kz * wierzcholki[i + 1]!));
    return skrocenie <= beton.epsGr * (1 + 1e-9) && najbardziejRozciagany(o) <= stal.epsGr;
  };
  const wRysie = (o: Obciazenie, start: Odksztalcenia | null) => {
    const s = szukaj(o, start ?? wFazieI(o)) ?? (start ? szukaj(o, wFazieI(o)) : null);
    return s && wGranicach(s) ? s : null;
  };

  const rysowanie = (o: Obciazenie): number => {
    let naj = 0;
    for (const [cN, cM, cB] of wplywy) naj = Math.max(naj, cN * o.N + cM * o.M + cB * o.Mbok);
    return naj / model.beton.fctm;
  };

  /**
   * Stany, w których przy ostatnim kierunku obciążenia pręty zaczęły płynąć i w których przekrój się wyczerpał. W sąsiednich stacjach
   * kierunek jest zwykle ten sam, więc nie trzeba ich szukać od nowa.
   */
  let plyniecie: Zapamietany<Odksztalcenia> | null = null;
  let wyczerpanie: Zapamietany<Rozwiazanie> | null = null;

  return {
    p, Ec, stal, rysowanie,
    zHistoria(o, gotowy, dawne) {
      const k = Math.max(rysowanie(o), dawne);
      // Równowaga w rysie nie zależy od historii. Zależy od niej tylko to, czy rysa jest.
      return k > 1 && gotowy.zarysowany ? { ...gotowy, rysowanie: k } : k <= 1 && !gotowy.zarysowany ? { ...gotowy, rysowanie: k } : null;
    },
    obok(o, dawne, blisko) {
      const k = Math.max(rysowanie(o), dawne);
      if (!(k > 1)) return { ...wFazieI(o), zarysowany: false, rysowanie: k, przeciazony: false, sztywnosc: null };
      const s = wRysie(o, blisko.sztywnosc ? blisko : null);
      return s && { ...s, zarysowany: true, rysowanie: k, przeciazony: false };
    },
    sigmaBetonu: (eps, zarysowany) => (!zarysowany ? Ec * eps : eps < 0 ? -beton.s(-eps) : 0),
    stan(o, dawne, start, wymuszony) {
      const obecne = rysowanie(o);
      const k = Math.max(obecne, dawne);
      if (!(wymuszony ?? k > 1)) return { ...wFazieI(o), zarysowany: false, rysowanie: k, przeciazony: false, sztywnosc: null };
      const c0 = wyczerpanie && tenSamKierunek(o, wyczerpanie.o);
      if (c0 !== null && c0 <= 1) return { ...wyczerpanie!.stan, zarysowany: true, rysowanie: k, przeciazony: true };
      const gotowy = wRysie(o, start);
      if (gotowy) return { ...gotowy, zarysowany: true, rysowanie: k, przeciazony: false };
      // Równowagi nie ma. Szukamy największej części obciążenia, którą przekrój jeszcze przenosi.
      let [nosi, niszczy] = [0, 1];
      let ostatni: ReturnType<typeof wRysie> = null;
      for (let i = 0; i < POLOWIENIA; i++) {
        const c = (nosi + niszczy) / 2;
        const proba = wRysie(razy(o, c), ostatni);
        if (proba) [nosi, ostatni] = [c, proba];
        else niszczy = c;
      }
      if (ostatni) {
        wyczerpanie = { o: razy(o, nosi), stan: ostatni };
        return { ...ostatni, zarysowany: true, rysowanie: k, przeciazony: true };
      }
      // Bez prętów po stronie rozciąganej ostatni stan to chwila tuż przed pęknięciem.
      return { ...wFazieI(razy(o, obecne > 1 ? 1 / obecne : 1)), zarysowany: true, rysowanie: k, przeciazony: true, sztywnosc: null };
    },
    podatnosc(s, beta) {
      const f = s.zarysowany && s.sztywnosc ? podatnosc(s.sztywnosc, trzymana) : caly;
      const z = s.zarysowany ? zeta(s.rysowanie, 1, beta) : 0;
      // Przekrój, który już nic więcej nie przeniesie, nie ma skończonej podatności. Wtedy zostaje ta sprzed zarysowania.
      const srednia = (k: 3 | 5) => (f[k]! > 0 && Number.isFinite(f[k]!) ? z * f[k]! + (1 - z) * caly[k]! : caly[k]!);
      return { pion: srednia(3), bok: srednia(5) };
    },
    krzywizna(o, s, { beta, epsCs }) {
      const I = wFazieI(o);
      if (!s.zarysowany || !s.sztywnosc) {
        const cs = epsCs !== 0 ? odSkurczu(caly, epsCs) : { ky: 0, kz: 0 };
        const stan = s.zarysowany ? s : I;
        return { pion: -(stan.ky + cs.ky), bok: stan.kz + cs.kz };
      }
      // Beton między rysami pomaga stali. Po uplastycznieniu pomaga już tylko tyle, ile w chwili, w której się zaczęło.
      if (najbardziejRozciagany(s) > stal.epsY) {
        const y = poczatekPlyniecia(o, s);
        if (y) {
          const z = zeta(Math.max(1, y.c * rysowanie(o)), 1, beta);
          return { pion: -(s.ky - (1 - z) * (y.stan.ky - y.c * I.ky)), bok: s.kz - (1 - z) * (y.stan.kz - y.c * I.kz) };
        }
      }
      const z = zeta(s.rysowanie, 1, beta);
      const skurcz = epsCs !== 0 && prawo.rodzaj === 'liniowe';
      const cs1 = skurcz ? odSkurczu(caly, epsCs) : { ky: 0, kz: 0 };
      const wRysie = skurcz ? odSkurczu(podatnosc(s.sztywnosc, trzymana), epsCs) : cs1;
      // Bez żadnego obciążenia strefa ściskana nie istnieje, więc przekrój przez rysę nie ma sztywności, z której dałoby się to policzyć.
      const cs2 = Number.isFinite(wRysie.ky) && Number.isFinite(wRysie.kz) ? wRysie : cs1;
      return {
        pion: -(z * (s.ky + cs2.ky) + (1 - z) * (I.ky + cs1.ky)),
        bok: z * (s.kz + cs2.kz) + (1 - z) * (I.kz + cs1.kz),
      };
    },
  };

  /** Beton kurczy się, a pręty go trzymają, więc przekrój wygina się w stronę, po której jest ich więcej. */
  function odSkurczu(f: Float64Array, epsCs: number): Odksztalcenia {
    let [F, Sy, Sz] = [0, 0, 0];
    for (const { y, z, As } of prety) {
      const sila = Es * As * epsCs;
      F += sila;
      Sy += sila * y;
      Sz += sila * z;
    }
    return odSil(f, F, Sy, trzymana ? 0 : Sz);
  }

  /**
   * Część obciążenia, przy której pierwszy pręt zaczyna płynąć. Do tej chwili wydłużenie rośnie prawie proporcjonalnie, więc wystarczy
   * kilka razy poprawić mnożnik o stosunek wydłużeń. Zaczynamy od wyniku z sąsiedniej stacji.
   */
  function poczatekPlyniecia(o: Obciazenie, koniec: Odksztalcenia): { c: number; stan: Odksztalcenia } | null {
    const wielkosc = (q: Obciazenie) => Math.abs(q.M) + Math.abs(q.Mbok) + 100 * Math.abs(q.N);
    let c = plyniecie ? Math.min(1, wielkosc(plyniecie.o) / wielkosc(o)) : Math.max(0.5, stal.epsY / najbardziejRozciagany(koniec));
    let stan: Odksztalcenia | null = plyniecie?.stan ?? null;
    let nosi: { c: number; stan: Odksztalcenia } | null = null;
    for (let i = 0; i < 10; i++) {
      const s = wRysie(razy(o, c), stan ?? { e0: koniec.e0 * c, ky: koniec.ky * c, kz: koniec.kz * c });
      if (!s) return nosi;
      stan = s;
      const wzgledne = najbardziejRozciagany(s) / stal.epsY;
      if (wzgledne <= 1) nosi = { c, stan: s };
      if (Math.abs(wzgledne - 1) <= DOKLADNOSC_PLYNIECIA) {
        plyniecie = { o: razy(o, c), stan: s };
        return { c, stan: s };
      }
      const nowe = c / Math.min(1.5, Math.max(0.7, wzgledne));
      c = nowe < 1 ? nowe : (c + 1) / 2;
    }
    return nosi;
  }
}

/** Pomoc betonu między rysami zmienia się powoli, więc początek płynięcia wystarczy znać z dokładnością do jednej tysięcznej. */
const DOKLADNOSC_PLYNIECIA = 1e-3;

/** Naprężenie zaokrąglamy w górę do tej części f_ck, żeby nie budować osobnego przekroju w każdej stacji. */
const KROK_PELZANIA = 0.005;

/**
 * Pełzanie mocno ściśniętego betonu, 3.1.4(4), tak jak w `pelzanie-nieliniowe.ts`, ale z naprężeniem z najbardziej ściskanego naroża.
 * Oddaje przekrój z większym współczynnikiem pełzania albo null, gdy pełzanie jest proporcjonalne do naprężenia.
 */
export function pelzajacyUkosnie(model: Model, phi: number) {
  const { stal: { Es }, beton: { fck, Ecm }, beton28 } = model;
  const doraznie = new Map<Sekcja, PrzekrojUzytkowy>();
  const pelzajace = new Map<string, PrzekrojUzytkowy>();
  return (sekcja: Sekcja, o: Obciazenie, s: StanUkosny): { przekroj: PrzekrojUzytkowy; kSigma: number } | null => {
    let d = doraznie.get(sekcja);
    if (!d) doraznie.set(sekcja, (d = przekrojUzytkowy(model, sekcja, { rodzaj: 'liniowe', alfaE: Es / Ecm })));
    const kSigma = najwiekszeSciskanie(d, d.stan(o, 0, s, s.zarysowany)) / fck;
    if (kSigma <= GRANICA_PELZANIA) return null;
    const k = Math.min(1, Math.ceil(kSigma / KROK_PELZANIA) * KROK_PELZANIA);
    const klucz = `${sekcja.indeks}/${zKropka(k, 3)}`;
    let q = pelzajace.get(klucz);
    if (!q) pelzajace.set(klucz, (q = przekrojUzytkowy(model, sekcja, { rodzaj: 'liniowe', alfaE: (Es * (1 + phi * mnoznikPelzania(k))) / beton28.Ecm })));
    return { przekroj: q, kSigma };
  };
}

/** Ściskanie w najbardziej ściskanym narożu, MPa, nieujemne. */
export function najwiekszeSciskanie(q: PrzekrojUzytkowy, s: StanUkosny): number {
  const { wierzcholki: w } = q.p;
  let naj = 0;
  for (let i = 0; i < w.length; i += 2) naj = Math.max(naj, -q.sigmaBetonu(s.e0 + s.ky * w[i]! + s.kz * w[i + 1]!, s.zarysowany && s.sztywnosc !== null));
  return naj;
}

/** Rozciąganie w najbardziej rozciąganym pręcie, MPa, nieujemne. */
export const najwiekszeRozciaganie = (q: PrzekrojUzytkowy, s: StanUkosny): number =>
  q.p.prety.reduce((m, r) => Math.max(m, q.stal.s(s.e0 + s.ky * r.y + s.kz * r.z)), 0);

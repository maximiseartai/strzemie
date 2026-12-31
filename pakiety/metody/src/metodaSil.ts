/**
 * Metoda sił krok po kroku: układ podstawowy, stany jednostkowe, współczynniki δ, układ równań, nałożenie i kontrola kinematyczna.
 * Wszystkie liczby wychodzą z rozpisanego mnożenia wykresów, więc to, co widać na ekranie, jest tym, z czego powstał wynik.
 */
import { bezResztek, bezResztekRazem, najwiekszyModul, obciazenieWiezi, ostrzezenia, policzUklad, rachunek, RUCHY, RUCHY_PRETA, zbudujModel, zdejmijWiez, type Policzony, type Rachunek, type Uklad, type WiezUkladu, type ZUwagami } from '@strzemie/uklady';

import { rozpiszPrace, ruchPodpory, type Praca } from './praca.ts';
import { kluczWiezi, ocenPodstawowy, sztywnoscWiezi, ukladyPodstawowe, wiezi } from './wiezi.ts';
import { mnoznikiPrzyczyn, odPrzyczyn, odPrzypadku, PRZYCZYNY, wedlugPrzyczyn, type Przyczyna } from './zadanie.ts';
import { doCyfr } from '@strzemie/silnik/zapis';

const stanX = (i: number): string => `X${i + 1}`;

export interface MetodaSil extends ZUwagami {
  uklad: Uklad;
  zdjete: readonly WiezUkladu[];
  /** Układ bez zdjętych więzi: najpierw trzy przyczyny, potem stany X = 1. */
  podstawowy: Policzony;
  /** δᵢₖ z rozpisanym mnożeniem. Podatność zdjętej sprężyny jest w `podatnosci`. */
  delta: Praca[][];
  /** 1/k zdjętej sprężyny, dodawane do δᵢᵢ. Zero przy sztywnej więzi. */
  podatnosci: number[];
  /** Wyrazy wolne: δᵢP, δᵢt i δᵢΔ. */
  wolne: Record<Przyczyna, Praca[]>;
  /** O ile zdjęta podpora sama się przesunęła. To prawa strona równania. */
  prawa: number[];
  /** Sztywność, przez którą dzieli się wszystkie współczynniki. */
  EI: number;
}

/** @param zdjete tyle więzi, ile wynosi stopień niewyznaczalności, albo mniej: wtedy układ podstawowy jest jeszcze niewyznaczalny */
export function metodaSil(zadany: Uklad, zdjete: readonly WiezUkladu[]): MetodaSil | null {
  const uklad = wedlugPrzyczyn(zadany);
  const bezWiezi = zdjete.reduce(zdejmijWiez, uklad);
  const podstawowy = policzUklad({
    ...bezWiezi,
    przypadki: [...bezWiezi.przypadki, ...zdjete.map((_, i) => ({ id: stanX(i), nazwa: stanX(i), dzialanie: 'G' as const }))],
    obciazenia: [...bezWiezi.obciazenia, ...zdjete.flatMap((w, i) => obciazenieWiezi(bezWiezi, w, stanX(i)))],
  });
  if (!podstawowy.ok) return null;
  const jedynki = zdjete.map((_, i) => odPrzypadku(podstawowy, stanX(i)));
  const od = (p: Przyczyna) => {
    const rzeczywisty = odPrzyczyn(podstawowy, [p]);
    return jedynki.map((j) => rozpiszPrace(j, rzeczywisty));
  };
  return {
    uklad, zdjete, podstawowy, uwagi: ostrzezenia(podstawowy),
    delta: jedynki.map((i) => jedynki.map((k) => rozpiszPrace(i, k))),
    podatnosci: zdjete.map((w) => { const k = sztywnoscWiezi(uklad, w); return k === null ? 0 : 1 / k; }),
    wolne: { sily: od('sily'), temperatura: od('temperatura'), osiadanie: od('osiadanie') },
    prawa: zdjete.map((w) => (w.co === 'podpora' ? ruchPodpory(odPrzyczyn(podstawowy, ['osiadanie']), w.wezel, w.ruch) : 0)),
    EI: sztywnoscPorownawcza(uklad),
  };
}

/** δᵢₖ razem z podatnością zdjętej sprężyny. Współczynnik, który ma być zerem, jest zerem, a nie resztką z prawie nierozciągliwych prętów. */
export function wspolczynnik(m: MetodaSil, i: number, k: number): number {
  const d = m.delta[i]![k]!.razem;
  return i === k ? d + m.podatnosci[i]! : d ** 2 < 1e-14 * Math.abs(m.delta[i]![i]!.razem * m.delta[k]![k]!.razem) ? 0 : d;
}

export const wyrazWolny = (m: MetodaSil, i: number, przyczyny: readonly Przyczyna[]): number => przyczyny.reduce((s, p) => s + m.wolne[p][i]!.razem, 0);
const prawaStrona = (m: MetodaSil, i: number, przyczyny: readonly Przyczyna[]): number => (przyczyny.includes('osiadanie') ? m.prawa[i]! : 0);

/** Eliminacja Gaussa z wyborem największego wyrazu. */
export function rozwiaz(A: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length;
  const m = A.map((w, i) => [...w, b[i]!]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(m[i]![k]!) > Math.abs(m[p]![k]!)) p = i;
    [m[k], m[p]] = [m[p]!, m[k]!];
    for (let i = k + 1; i < n; i++) {
      const c = m[i]![k]! / m[k]![k]!;
      for (let j = k; j <= n; j++) m[i]![j]! -= c * m[k]![j]!;
    }
  }
  const x = b.map(() => 0);
  for (let i = n - 1; i >= 0; i--) x[i] = (m[i]![n]! - m[i]!.slice(i + 1, n).reduce((s, v, j) => s + v * x[i + 1 + j]!, 0)) / m[i]![i]!;
  return x;
}

export interface Rownania {
  delta: number[][];
  /** Wyraz wolny i prawa strona każdego równania. */
  wolne: number[];
  prawa: number[];
  X: number[];
}

/** Układ równań kanonicznych. Z podaną liczbą cyfr znaczących liczy tak, jak student, który zaokrągla każdy współczynnik. */
export function rownania(m: MetodaSil, przyczyny: readonly Przyczyna[], cyfry?: number): Rownania {
  const z = (v: number) => (cyfry === undefined ? v : doCyfr(v, cyfry));
  // Na kartce EI stoi przed nawiasem, więc zaokrągla się liczbę nad EI.
  const { EI } = m;
  const delta = m.zdjete.map((_, i) => m.zdjete.map((_w, k) => z(wspolczynnik(m, i, k) * EI) / EI));
  const wolne = m.zdjete.map((_, i) => z(wyrazWolny(m, i, przyczyny) * EI) / EI);
  const prawa = m.zdjete.map((_, i) => prawaStrona(m, i, przyczyny));
  const X = rozwiaz(delta, wolne.map((v, i) => prawa[i]! - v)).map(z);
  const skalaDelty = najwiekszyModul(delta.flat());

  return { delta: delta.map((w) => w.map((v) => bezResztek(v, skalaDelty))), wolne: bezResztekRazem(wolne), prawa, X: bezResztekRazem(X) };
}

/** Przemieszczenie w miejscu zdjętej więzi przy tych X. Zero = szczelina się zamknęła. */
export const szczeliny = (m: MetodaSil, przyczyny: readonly Przyczyna[], X: readonly number[]): number[] =>
  m.zdjete.map((_, i) => X.reduce((s, x, k) => s + x * wspolczynnik(m, i, k), wyrazWolny(m, i, przyczyny) - prawaStrona(m, i, przyczyny)));

/** Nałożenie: stan od obciążeń i stany jednostkowe razy X. Siła X, która zastąpiła podporę, jest w wyniku z powrotem jej reakcją. */
export function nalozenie(m: MetodaSil, przyczyny: readonly Przyczyna[], X: readonly number[]): Rachunek {
  const { model } = m.podstawowy;
  const r = rachunek(m.podstawowy, mnoznikiPrzyczyn(m.podstawowy, przyczyny).map((v, i) => (i < PRZYCZYNY.length ? v : X[i - PRZYCZYNY.length]!)));
  const [reakcje, konce] = [r.stan.reakcje.slice(), r.stan.konce.slice()];
  m.zdjete.forEach((w, i) => {
    if (w.co === 'podpora') {
      const nr = model.numerWezla.get(w.wezel)!;
      const k = RUCHY.indexOf(w.ruch);
      const osie = model.osieWezlow[nr];
      for (let j = 0; j < 3; j++) reakcje[6 * nr + (k < 3 ? 0 : 3) + j]! += X[i]! * (osie ? osie[3 * (k % 3) + j]! : Number(j === k % 3));
    } else if (w.co === 'koniec') {
      const k = RUCHY_PRETA.indexOf(w.ruch);
      // Siła na końcu pręta jest w osiach pręta, a X ma znak wykresu.
      konce[12 * model.numerPreta.get(w.pret)! + (w.koniec === 'od' ? k : 6 + k)]! += X[i]! * (w.koniec === 'od' ? -1 : 1) * (w.ruch === 'pion' ? -1 : 1);
    }
  });
  return { ...r, stan: { ...r.stan, reakcje, konce } };
}

// --- Kontrola kinematyczna ---

export interface Kontrola {
  /** Więź, której przemieszczenie znamy, bo podpora tam stoi. */
  wiez: WiezUkladu;
  /** Drugi układ podstawowy, w którym stoi siła wirtualna. */
  zdjete: WiezUkladu[];
  jednostkowy: Rachunek;
  /** Stan z nałożenia, z X zaokrąglonym jak na kartce. */
  rzeczywisty: Rachunek;
  praca: Praca;
  /** Przemieszczenie, które powinno wyjść. */
  znane: number;
  /** Ile brakuje do niego. */
  reszta: number;
  najwiekszy: number;
  /** Reszta przez największy składnik, w %. */
  blad: number;
}

/** Więzi, na których da się zrobić kontrolę: ich przemieszczenie jest znane, a w równaniach jeszcze go nie użyto. */
export function doKontroli(m: MetodaSil, wynik: Policzony): WiezUkladu[] {
  const zdjete = new Set(m.zdjete.map(kluczWiezi));
  return wiezi(wynik).filter((w) => !zdjete.has(kluczWiezi(w)) && sztywnoscWiezi(m.uklad, w) === null);
}

const skladniki = (p: Praca): number[] => [...p.mnozenia.flatMap((q) => q.figury), ...p.sprezyny, ...p.ogrzania, ...p.osiadania].map((v) => v.wklad);

/**
 * Drugi układ podstawowy ma zdjętą więź `wiez` i tyle innych, żeby został statycznie wyznaczalny. Zmieniamy jak najmniej: jedną ze zdjętych
 * więzi wstawiamy z powrotem.
 */
export function kontrola(m: MetodaSil, przyczyny: readonly Przyczyna[], X: readonly number[], wiez: WiezUkladu): Kontrola | null {
  const zdjete = m.zdjete.map((_, i) => [wiez, ...m.zdjete.filter((_w, k) => k !== i)]).find((z) => ocenPodstawowy(m.uklad, z).stan === 'gotowy');
  if (!zdjete) return null;
  const drugi = metodaSil(m.uklad, zdjete);
  if (!drugi) return null;
  return ocenKontrole(wiez, zdjete, odPrzypadku(drugi.podstawowy, stanX(0)), nalozenie(m, przyczyny, X), prawaStrona(drugi, 0, przyczyny));
}

function ocenKontrole(wiez: WiezUkladu, zdjete: WiezUkladu[], jednostkowy: Rachunek, rzeczywisty: Rachunek, znane: number): Kontrola {
  const praca = rozpiszPrace(jednostkowy, rzeczywisty);
  const reszta = praca.razem - znane;
  const najwiekszy = Math.max(Math.abs(znane), ...skladniki(praca).map(Math.abs));
  return { wiez, zdjete, jednostkowy, rzeczywisty, praca, znane, reszta, najwiekszy, blad: najwiekszy === 0 ? 0 : (100 * Math.abs(reszta)) / najwiekszy };
}

/**
 * Kontrola gotowego rozwiązania z dowolnej metody: na kilku układach podstawowych szukamy przemieszczeń, które znamy, bo stoi tam podpora
 * albo pręt się nie łamie.
 */
export function kontroleRozwiazania(wprost: Policzony, rzeczywisty: Rachunek, przyczyny: readonly Przyczyna[], ile = 4): Kontrola[] {
  const { uklad } = wprost.model;
  const znalezione = new Map<string, Kontrola>();
  for (const zdjete of ukladyPodstawowe(wprost, ile)) {
    const m = metodaSil(uklad, zdjete);
    if (!m) continue;
    zdjete.forEach((wiez, i) => {
      if (znalezione.size >= ile || znalezione.has(kluczWiezi(wiez)) || sztywnoscWiezi(uklad, wiez) !== null) return;
      const k = ocenKontrole(wiez, zdjete, odPrzypadku(m.podstawowy, stanX(i)), rzeczywisty, prawaStrona(m, i, przyczyny));
      if (k.najwiekszy > 1e-12) znalezione.set(kluczWiezi(wiez), k);
    });
  }
  return [...znalezione.values()];
}

/** Do tylu procent błąd to zaokrąglenia, a nie pomyłka. Próg z zajęć w Poznaniu. */
export const PROG_KONTROLI = 1;

// --- Zapis ---

export { doCyfr };

/** EI, przez które dzieli się wszystkie przemieszczenia: podane w zadaniu, a jak nie, to najsłabszego pręta zginanego. W kratownicy EA. */
export function sztywnoscPorownawcza(uklad: Uklad): number {
  if (uklad.zapis?.EI) return uklad.zapis.EI;
  const { prety } = zbudujModel(uklad);
  const zginane = prety.filter((p) => p.dane.praca !== 'osiowa');
  return Math.min(...(zginane.length > 0 ? zginane.map((p) => p.cechy.E * p.cechy.I) : prety.map((p) => p.cechy.EA)));
}

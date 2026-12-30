/**
 * Wspólna podstawa stanów granicznych nośności: wytrzymałości obliczeniowe, zapis śladu i budowa `Sprawdzenie`.
 * Wewnątrz `sgn` liczymy w N i mm. Funkcje publiczne oddają kN i kNm.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Strona } from '../przekroj/geometria.ts';
import type { PretWPrzekroju } from '../przekroj/prety.ts';
import { DOMYSLNE } from '../domyslne.ts';
import type { GrupaPretow, Projekt } from '../schemat.ts';
import type { Krok, Sprawdzenie, Tablica } from '../wyniki.ts';

export type { Strona } from '../przekroj/geometria.ts';

export const przeciwna = (strona: Strona): Strona => (strona === 'dol' ? 'gora' : 'dol');

// --- Zapis śladu ---

/** Liczba w LaTeX-u z przecinkiem dziesiętnym. */
export const tex = (v: number, miejsca = 1): string => v.toFixed(miejsca).replace('.', '{,}');

/** Liczba w zwykłym zdaniu. */
export const pl = (v: number, miejsca = 0): string => v.toFixed(miejsca).replace('.', ',');

/** Czy ślad jest prowadzony i nie ma w nim jeszcze tej wielkości. Wytrzymałości potrzebuje kilka funkcji, a krok ma być jeden. */
const brakuje = (slad: Krok[] | undefined, symbol: string): slad is Krok[] =>
  slad !== undefined && !slad.some((k) => k.symbol === symbol);

// --- Wytrzymałości obliczeniowe, MPa ---

export function fcd({ beton, projekt: { parametry: p } }: Model, slad?: Krok[]): number {
  const wynik = (p.alfaCC * beton.fck) / p.gammaC;
  if (brakuje(slad, 'f_{cd}')) {
    slad.push({
      symbol: 'f_{cd}', punkt: '3.1.6 (3.15)', jednostka: 'MPa', wynik,
      opis: 'Obliczeniowa wytrzymałość betonu na ściskanie, czyli wytrzymałość charakterystyczna z zapasem bezpieczeństwa.',
      wzor: String.raw`f_{cd} = \frac{\alpha_{cc} \cdot f_{ck}}{\gamma_C}`,
      podstawienie: String.raw`\frac{${tex(p.alfaCC, 2)} \cdot ${tex(beton.fck)}}{${tex(p.gammaC, 2)}}`,
    });
  }
  return wynik;
}

export function fctd({ beton, projekt: { parametry: p } }: Model, slad?: Krok[]): number {
  const wynik = (p.alfaCT * beton.fctk005) / p.gammaC;
  if (brakuje(slad, 'f_{ctd}')) {
    slad.push({
      symbol: 'f_{ctd}', punkt: '3.1.6 (3.16)', jednostka: 'MPa', wynik,
      opis: 'Obliczeniowa wytrzymałość betonu na rozciąganie.',
      wzor: String.raw`f_{ctd} = \frac{\alpha_{ct} \cdot f_{ctk,0{,}05}}{\gamma_C}`,
      podstawienie: String.raw`\frac{${tex(p.alfaCT, 2)} \cdot ${tex(beton.fctk005, 3)}}{${tex(p.gammaC, 2)}}`,
    });
  }
  return wynik;
}

export function fyd({ stal, projekt: { parametry: p } }: Model, slad?: Krok[]): number {
  const wynik = stal.fyk / p.gammaS;
  if (brakuje(slad, 'f_{yd}')) {
    slad.push({
      symbol: 'f_{yd}', punkt: '3.2.7', jednostka: 'MPa', wynik,
      opis: 'Obliczeniowa granica plastyczności prętów podłużnych. Przy tym naprężeniu stal zaczyna płynąć.',
      wzor: String.raw`f_{yd} = \frac{f_{yk}}{\gamma_S}`,
      podstawienie: String.raw`\frac{${tex(stal.fyk)}}{${tex(p.gammaS, 2)}}`,
    });
  }
  return wynik;
}

export function fywd({ stalStrzemion, projekt: { parametry: p } }: Model, slad?: Krok[]): number {
  const wynik = stalStrzemion.fyk / p.gammaS;
  if (brakuje(slad, 'f_{ywd}')) {
    slad.push({
      symbol: 'f_{ywd}', punkt: '3.2.7', jednostka: 'MPa', wynik,
      opis: 'Obliczeniowa granica plastyczności strzemion.',
      wzor: String.raw`f_{ywd} = \frac{f_{ywk}}{\gamma_S}`,
      podstawienie: String.raw`\frac{${tex(stalStrzemion.fyk)}}{${tex(p.gammaS, 2)}}`,
    });
  }
  return wynik;
}

/** Współczynnik osłabienia betonu zarysowanego ukośnie. */
export function ni({ beton }: Model, slad?: Krok[]): number {
  const wynik = 0.6 * (1 - beton.fck / 250);
  if (slad && brakuje(slad, String.raw`\nu`)) {
    slad.push({
      symbol: String.raw`\nu`, punkt: '6.2.2(6) (6.6N)', jednostka: '', wynik,
      opis: 'Beton przecięty ukośnymi rysami jest słabszy na ściskanie, a ten współczynnik mówi, ile z jego wytrzymałości zostaje.',
      wzor: String.raw`\nu = 0{,}6 \cdot (1 - \frac{f_{ck}}{250})`,
      podstawienie: String.raw`0{,}6 \cdot (1 - \frac{${tex(beton.fck)}}{250})`,
    });
  }
  return wynik;
}

/** Czy coś trzyma belkę z boku na całej długości. Przy kątowym mówi o tym też sam przekrój, bo bez podparcia zgina się on ukośnie. */
export const stezonaZBoku = ({ belka, przekroj }: Projekt): boolean =>
  (belka.stezonaZBoku ?? DOMYSLNE.stezonaZBoku) || (przekroj.ksztalt === 'katowy' && przekroj.usztywniony);

// --- Pręty przekroju ---

export const polozeniePreta = (model: Model, pret: PretWPrzekroju): GrupaPretow['polozenie'] =>
  model.projekt.zbrojenie.prety[pret.indeksGrupy]!.polozenie;

export const polePretow = (model: Model, sekcja: Sekcja, polozenie: GrupaPretow['polozenie']): number =>
  sekcja.prety.reduce((s, p) => (polozeniePreta(model, p) === polozenie ? s + p.As : s), 0);

/**
 * Wysokość użyteczna: od krawędzi ściskanej do środka ciężkości głównych prętów strony rozciąganej, mm.
 * Pręty boczne pracują przy zginaniu, ale nie są pasem kratownicy, więc tu ich nie wliczamy. Bez prętów po tej stronie 0.
 */
export function wysokoscUzyteczna(model: Model, sekcja: Sekcja, strona: Strona): number {
  let As = 0;
  let S = 0;
  for (const p of sekcja.prety) {
    if (polozeniePreta(model, p) !== strona) continue;
    As += p.As;
    S += p.As * (strona === 'dol' ? model.geometria.h - p.y : p.y);
  }
  return As > 0 ? S / As : 0;
}

// --- Sprawdzenia ---

/** Skutek przez nośność. Zerowy skutek nie wymaga żadnej nośności, a niezerowy przy jej braku daje nieskończoność. */
export const stosunek = (skutek: number, nosnosc: number): number => (skutek <= 0 ? 0 : skutek / nosnosc);

/** Progi z research/04: do 90% spełnione, do 100% blisko granicy. Wynik, którego nie da się policzyć (NaN), nigdy nie jest spełniony. */
export const statusWytezenia = (wytezenie: number): Sprawdzenie['status'] =>
  wytezenie <= 0.9 ? 'spelnione' : wytezenie <= 1 ? 'blisko' : 'przekroczone';

type Dane = Omit<Sprawdzenie, 'wytezenie' | 'status' | 'opis'> & {
  opis: { dobrze: string; zle: string };
  /** Gdy podane, zastępuje stosunek wartości do granicy. */
  wytezenie?: number;
};

export function sprawdzenie({ opis, ...dane }: Dane): Sprawdzenie {
  const { wartosc, granica, warunek } = dane;
  const wytezenie = dane.wytezenie ?? (warunek === 'max' ? stosunek(wartosc, granica) : stosunek(granica, wartosc));
  const status = statusWytezenia(wytezenie);
  return { ...dane, wytezenie, status, opis: status === 'przekroczone' ? opis.zle : opis.dobrze };
}

/** Warunek spełniony albo nie, np. klasa betonu lub liczba prętów w narożu. Trafienie dokładnie w granicę nie jest „blisko”. */
export function zeroJedynkowe(dane: Dane): Sprawdzenie {
  const wynik = sprawdzenie(dane);
  return wynik.status === 'blisko' ? { ...wynik, status: 'spelnione' } : wynik;
}

export const nieDotyczy = (
  dane: Pick<Sprawdzenie, 'id' | 'nazwa' | 'grupa' | 'punkt' | 'warunek' | 'jednostka' | 'opis'>,
): Sprawdzenie => ({ ...dane, wartosc: 0, granica: 0, wytezenie: 0, x: null, status: 'nieDotyczy' });

/** @param remis rozstrzyga między równymi, np. na płaskim wierzchołku przesuniętego wykresu momentów */
export function indeksNajwiekszego(t: Tablica, remis: (i: number) => number = () => 0): number {
  let k = 0;
  for (let i = 1; i < t.length; i++) {
    const rowne = Math.abs(t[i]! - t[k]!) <= 1e-9 * t[k]!;
    if (rowne ? remis(i) > remis(k) * (1 + 1e-9) : t[i]! > t[k]!) k = i;
  }
  return k;
}

/**
 * Wspólna podstawa stanów granicznych nośności: wytrzymałości obliczeniowe, zapis śladu i budowa `Sprawdzenie`.
 * Wewnątrz `sgn` liczymy w N i mm. Funkcje publiczne oddają kN i kNm.
 */
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import type { Model, Sekcja } from '../model.ts';
import type { Strona } from '../przekroj/geometria.ts';
import type { PretWPrzekroju } from '../przekroj/prety.ts';
import type { ZwezonaPolka } from '../przekroj/wspolpraca.ts';
import type { GrupaPretow, Parametry, Projekt } from '../schemat.ts';
import type { Krok, Sprawdzenie, Tablica } from '../wyniki.ts';
import { pl, tex, texKrotko } from '../zapis.ts';
import { gamma, granicaStali, zBetonu } from './zrodla.ts';

export type { Strona } from '../przekroj/geometria.ts';

export const przeciwna = (strona: Strona): Strona => (strona === 'dol' ? 'gora' : 'dol');

// --- Zapis śladu ---

export { pl, tex, texKrotko };

/** Ilość, której brakuje albo którą trzeba dodać. W górę, żeby zaokrąglona rada nie była za mała ani zerowa. */
export const wGore = (v: number, miejsca = 0): string => {
  const krok = 10 ** miejsca;
  return pl((v > 0 ? Math.max(1, Math.ceil(v * krok - 1e-6)) : 0) / krok, miejsca);
};

/** Czy ślad jest prowadzony i nie ma w nim jeszcze tej wielkości. Wytrzymałości potrzebuje kilka funkcji, a krok ma być jeden. */
const brakuje = (slad: Krok[] | undefined, symbol: string): slad is Krok[] =>
  slad !== undefined && !slad.some((k) => k.symbol === symbol);

// --- Wytrzymałości obliczeniowe, MPa ---

export function fcd(model: Model, slad?: Krok[]): number {
  const { beton, projekt: { parametry: p } } = model;
  const wynik = (p.alfaCC * beton.fck) / p.gammaC;
  if (brakuje(slad, 'f_{cd}')) {
    slad.push({
      symbol: 'f_{cd}', punkt: '3.1.6 (3.15)', jednostka: 'MPa', wynik,
      opis: 'Obliczeniowa wytrzymałość betonu na ściskanie, czyli wytrzymałość charakterystyczna z zapasem bezpieczeństwa.',
      wzor: String.raw`f_{cd} = \frac{\alpha_{cc} \cdot f_{ck}}{\gamma_C}`,
      ...podstaw`\frac{${wpisz(Liczba.dane(model.projekt).parametry.alfaCC, 2)} \cdot ${zBetonu(model, 'Wytrzymałość charakterystyczna', (b) => b.fck, 'MPa')}}{${wpisz(gamma(model, 'gammaC'), 2)}}`,
    });
  }
  return wynik;
}

export function fctd(model: Model, slad?: Krok[]): number {
  const { beton, projekt: { parametry: p } } = model;
  const wynik = (p.alfaCT * beton.fctk005) / p.gammaC;
  if (brakuje(slad, 'f_{ctd}')) {
    slad.push({
      symbol: 'f_{ctd}', punkt: '3.1.6 (3.16)', jednostka: 'MPa', wynik,
      opis: 'Obliczeniowa wytrzymałość betonu na rozciąganie.',
      wzor: String.raw`f_{ctd} = \frac{\alpha_{ct} \cdot f_{ctk,0{,}05}}{\gamma_C}`,
      ...podstaw`\frac{${wpisz(Liczba.dane(model.projekt).parametry.alfaCT, 2)} \cdot ${wpisz(zBetonu(model, 'Wytrzymałość na rozciąganie, kwantyl 5%', (b) => b.fctk005, 'MPa'), 3)}}{${wpisz(gamma(model, 'gammaC'), 2)}}`,
    });
  }
  return wynik;
}

export function fyd(model: Pick<Model, 'stal' | 'sytuacja'> & { projekt: { parametry: Pick<Parametry, 'gammaS'>; materialy?: Projekt['materialy'] } }, slad?: Krok[]): number {
  const { stal, projekt: { parametry: p } } = model;
  const wynik = stal.fyk / p.gammaS;
  if (brakuje(slad, 'f_{yd}')) {
    slad.push({
      symbol: 'f_{yd}', punkt: '3.2.7', jednostka: 'MPa', wynik,
      opis: 'Obliczeniowa granica plastyczności prętów podłużnych. Przy tym naprężeniu stal zaczyna płynąć.',
      wzor: String.raw`f_{yd} = \frac{f_{yk}}{\gamma_S}`,
      ...podstaw`\frac{${granicaStali(stal, model.projekt, 'stalPodluzna')}}{${wpisz(gamma(model, 'gammaS'), 2)}}`,
    });
  }
  return wynik;
}

export function fywd(model: Model, slad?: Krok[]): number {
  const { stalStrzemion, projekt: { parametry: p } } = model;
  const wynik = stalStrzemion.fyk / p.gammaS;
  if (brakuje(slad, 'f_{ywd}')) {
    slad.push({
      symbol: 'f_{ywd}', punkt: '3.2.7', jednostka: 'MPa', wynik,
      opis: 'Obliczeniowa granica plastyczności strzemion.',
      wzor: String.raw`f_{ywd} = \frac{f_{ywk}}{\gamma_S}`,
      ...podstaw`\frac{${granicaStali(stalStrzemion, model.projekt, 'stalStrzemion')}}{${wpisz(gamma(model, 'gammaS'), 2)}}`,
    });
  }
  return wynik;
}

/** Krok śladu dla ściskanej półki, którą norma pozwala liczyć tylko w części. Bez zwężenia nic nie zapisuje. */
export const opiszZwezenie = ({ zwezone }: Pick<Sekcja, 'zwezone'>, rozciagana: Strona, slad: Krok[] | undefined): void => opiszPolke(zwezone?.[rozciagana]?.polka, slad);

/** To samo dla dowolnej zwężonej półki, na przykład rozciąganej w zbrojeniu minimalnym. */
export function opiszPolke(q: ZwezonaPolka | null | undefined, slad: Krok[] | undefined): void {
  if (!q || !brakuje(slad, 'b_{eff}')) return;
  const wysieg = String.raw`\min(0{,}2 \cdot b_i + 0{,}1 \cdot l_0; 0{,}2 \cdot l_0; b_i)`;
  slad.push({
    symbol: 'b_{eff}', punkt: '5.3.2.1(3) (5.7), (5.7a)', jednostka: 'mm', wynik: q.bw + q.ile * q.bEff,
    opis: `Szerokość współpracująca półki. Podana półka wystaje ${pl(q.b)} mm poza środnik, więcej niż 0,2·l0 = ${pl(200 * q.l0)} mm, więc jej dalsza część nie pracuje. l0 = ${pl(q.l0, 2)} m to odległość miejsc, w których moment jest zerem (rys. 5.2).`,
    wzor: String.raw`b_{eff} = b_w + ${q.ile === 2 ? String.raw`2 \cdot ` : ''}${wysieg}`,
    podstawienie: String.raw`${tex(q.bw, 0)} + ${q.ile === 2 ? String.raw`2 \cdot ` : ''}\min(0{,}2 \cdot ${tex(q.b, 0)} + 0{,}1 \cdot ${tex(q.l0 * 1000, 0)}; 0{,}2 \cdot ${tex(q.l0 * 1000, 0)}; ${tex(q.b, 0)})`,
  });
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

export { trzymanaZBoku as stezonaZBoku } from '../przekroj/kierunek.ts';

// --- Pręty przekroju ---

export const polozeniePreta = (model: Model, pret: PretWPrzekroju): GrupaPretow['polozenie'] =>
  model.projekt.zbrojenie.prety[pret.indeksGrupy]!.polozenie;

export const polePretow = (model: Model, sekcja: Sekcja, polozenie: GrupaPretow['polozenie']): number =>
  sekcja.prety.reduce((s, p) => (polozeniePreta(model, p) === polozenie ? s + p.As : s), 0);

/** Pręty jednej strony, na przykład 2⌀20 i 1⌀16. */
export type Sklad = { liczba: number; srednica: number }[];

/** Od najgrubszych, z grupami o tej samej średnicy razem. */
export function skladPretow(model: Model, sekcja: Sekcja, polozenie: GrupaPretow['polozenie']): Sklad {
  const ile = new Map<number, number>();
  for (const p of sekcja.prety) if (polozeniePreta(model, p) === polozenie) ile.set(p.srednica, (ile.get(p.srednica) ?? 0) + 1);
  return [...ile].map(([srednica, liczba]) => ({ liczba, srednica })).sort((a, b) => b.srednica - a.srednica);
}

export function najwiecejPretow(model: Model, strona: Strona): Sklad {
  const najpelniejsza = model.sekcje.reduce((a, b) => (polePretow(model, b, strona) > polePretow(model, a, strona) ? b : a));

  return skladPretow(model, najpelniejsza, strona);
}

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

/** Mniejsza z wysokości użytecznych po stronach, które mają pręty, mm. 0 = nie ma prętów. */
export function najmniejszeD(model: Model, sekcja: Sekcja): number {
  const d = (['dol', 'gora'] as const).map((s) => wysokoscUzyteczna(model, sekcja, s)).filter((v) => v > 0);
  return d.length > 0 ? Math.min(...d) : 0;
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

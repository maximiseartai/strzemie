/** Wspólne budowanie belek do testów. */
import { readFileSync } from 'node:fs';
import { analizuj, nowyProjekt, RODZAJE_PODPOR, zProjekt, type Analiza, type IdOddzialywania, type IdRodzajuPodpory, type Model, type Obciazenie, type Podpora, type Projekt, type Sprawdzenie } from '../src/index.ts';

/** Powtarzalny generator liczb losowych (mulberry32). */
export function losowe(ziarno: number) {
  let a = ziarno;
  const los = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return { los, miedzy: (min: number, max: number) => min + (max - min) * los(), z: <T>(l: readonly T[]): T => l[Math.floor(los() * l.length)]! };
}

export const liniowe = (id: string, dzialanie: IdOddzialywania, q: number, x1: number, x2: number, q2 = q): Obciazenie =>
  ({ id, nazwa: id, dzialanie, rodzaj: 'liniowe', x1, x2, q1: q, q2, mimosrod: 0 });
export const sila = (id: string, dzialanie: IdOddzialywania, x: number, P: number): Obciazenie =>
  ({ id, nazwa: id, dzialanie, rodzaj: 'sila', x, P, mimosrod: 0 });

/** Podpora danego rodzaju o szerokości 250 mm. */
export const podpora = (id: string, x: number, rodzaj: IdRodzajuPodpory, zmiany: Partial<Podpora> = {}): Podpora =>
  ({ id, x, wiezy: { ...RODZAJE_PODPOR[rodzaj].wiezy }, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0, ...zmiany });

/** Podpory przegubowe w podanych miejscach. Pierwsza trzyma belkę wzdłuż, reszta się przesuwa. */
export const przegubowe = (osie: readonly number[], zmiany: Partial<Podpora> = {}, nazwa: (i: number) => string = (i) => 'ABCDEFGH'[i]!): Podpora[] =>
  osie.map((x, i) => podpora(nazwa(i), x, i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna', zmiany));

/** Ta sama podpora, w której belka nie może się obrócić. */
export const utwierdzona = <T extends Pick<Podpora, 'wiezy'>>(p: T): T => ({ ...p, wiezy: { ...p.wiezy, obrot: 'zablokowany' } });

/** Belka 300 × 500 z C30/37 na przegubach w podanych miejscach, pręty i strzemiona na całej długości. */
export function belkaNaPodporach(osie: number[], dlugosc: number, obciazenia: Obciazenie[], zmien: (p: Projekt) => void = () => {}): Projekt {
  const p = nowyProjekt();
  p.belka = {
    dlugosc,
    podpory: przegubowe(osie),
  };
  p.zbrojenie.prety = [
    { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: dlugosc },
    { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: dlugosc },
  ];
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: dlugosc, srednica: 8, ramiona: 2, rozstaw: 150 }];
  p.ciezarWlasny = false;
  p.obciazenia = obciazenia;
  zmien(p);
  return p;
}

export const swobodna = (L: number, obciazenia: Obciazenie[], zmien?: (p: Projekt) => void): Projekt => belkaNaPodporach([0, L], L, obciazenia, zmien);

/** Wspornik utwierdzony po lewej. */
export function wspornik(L: number, obciazenia: Obciazenie[], zmien: (p: Projekt) => void = () => {}): Projekt {
  return belkaNaPodporach([0], L, obciazenia, (p) => { p.belka.podpory[0]!.wiezy.obrot = 'zablokowany'; zmien(p); });
}

export function policz(projekt: Projekt): { model: Model; analiza: Analiza; jedno: (id: string) => Sprawdzenie } {
  const w = analizuj(projekt);
  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));
  return { ...w, jedno: (id) => w.analiza.sprawdzenia.find((s) => s.id === id)! };
}

/** Projekt, na którym niezależny rachunek znalazł błąd: weryfikacja/od-zera/bledy. */
export const zBledow = (nazwa: string): Projekt =>
  zProjekt.parse(JSON.parse(readFileSync(new URL(`../../../weryfikacja/od-zera/bledy/${nazwa}.json`, import.meta.url), 'utf8')));

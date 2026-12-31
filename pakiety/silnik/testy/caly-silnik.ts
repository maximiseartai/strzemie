/** Woła na jednym projekcie każdą funkcję silnika, z której korzysta ekran, i zbiera wyjątki oraz puste liczby. */
import {
  analizuj, dobierzZbrojenie, ileUniesie, ileUniesieIstniejaca, krzywaMK, ksztaltyCzesci, polozenieOdlamka, probaModelu, przekrojW, ruchZniszczenia, rysunekDxf, sladObliczen,
  tenSamBeton, ugiecieWCzasie, wykazStali, zapasBelki, zbudujModel, type IdStanu, type Projekt, type Pytanie,
} from '../src/index.ts';

const STANY: readonly IdStanu[] = ['teraz', 'sgn', 'charakterystyczna', 'quasiStala'];

/** Pierwsza ścieżka, pod którą stoi NaN. Pręty, których w danym miejscu nie ma, i temperatura poza betonem mają go celowo, więc te pola pomijamy. */
function pusta(v: unknown, sciezka = '', pomin: ReadonlySet<string> = new Set()): string | null {
  if (typeof v === 'number') return Number.isNaN(v) ? sciezka : null;
  if (typeof v === 'string') return /NaN|undefined|Infinity/.test(v) ? `${sciezka}: ${v}` : null;
  if (ArrayBuffer.isView(v)) {
    const t = v as Float64Array;
    for (let i = 0; i < t.length; i++) if (Number.isNaN(t[i])) return `${sciezka}[${i}]`;
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  for (const [klucz, w] of Object.entries(v)) {
    if (pomin.has(klucz) || typeof w === 'function') continue;
    const p = pusta(w, sciezka ? `${sciezka}.${klucz}` : klucz, pomin);
    if (p) return p;
  }
  return null;
}

const CELOWO_PUSTE: ReadonlySet<string> = new Set(['sigmaPretow', 'sigmaStrzemion', 'yOsi', 'pole', 'model', 'podstawienie']);

export interface Usterka { funkcja: string; blad: string }

export interface WolneFunkcje {
  readonly dobor?: boolean;
  readonly uniesie?: boolean;
  readonly pekniecie?: boolean;
}

export interface Obejscie {
  readonly usterki: readonly Usterka[];
  readonly policzony: boolean;
}

export function obejdzSilnik(projekt: Projekt, wolne: WolneFunkcje = { dobor: true, uniesie: true, pekniecie: true }): Obejscie {
  const usterki: Usterka[] = [];
  const wolaj = <T>(funkcja: string, f: () => T, sprawdz = true): T | null => {
    try {
      const w = f();
      const p = sprawdz ? pusta(w, '', CELOWO_PUSTE) : null;
      if (p) usterki.push({ funkcja, blad: `pusta liczba w ${p}` });
      return w;
    } catch (e) {
      usterki.push({ funkcja, blad: e instanceof Error ? `${e.message} | ${(e.stack ?? '').split('\n').slice(1, 4).map((s) => s.trim().replace(/^at /, '').replace(/\(?file:.*\/silnik\//, '(')).join(' < ')}` : String(e) });
      return null;
    }
  };

  const wynik = wolaj('analizuj', () => analizuj(projekt));
  const policzony = wynik?.ok === true;
  if (wynik?.ok) {
    const { analiza } = wynik;
    for (const s of analiza.sprawdzenia) wolaj(`sladObliczen ${s.id}`, () => sladObliczen(wynik, s.id));
    for (const stan of STANY) for (const u of [0, 0.31, 1]) wolaj(`przekrojW ${stan}`, () => przekrojW(wynik, stan, u * projekt.belka.dlugosc));
    wolaj('zapasBelki', () => zapasBelki(wynik));
    wolaj('ugiecieWCzasie', () => ugiecieWCzasie(wynik));
    if (wolne.dobor) wolaj('dobierzZbrojenie', () => dobierzZbrojenie(projekt));
  } else if (wynik && wolne.dobor) wolaj('dobierzZbrojenie', () => dobierzZbrojenie(projekt));
  wolaj('wykazStali', () => (wynik ? wykazStali(projekt, wynik) : null));
  wolaj('rysunekDxf', () => (wynik ? rysunekDxf(projekt, wynik) : null));
  wolaj('tenSamBeton', () => tenSamBeton(projekt.przekroj, 'prostokat'));
  if (wolne.uniesie) {
    const L = projekt.belka.dlugosc;
    const pytania: Pytanie[] = [
      { obciazenie: { rodzaj: 'liniowe' }, pochodzenie: { rodzaj: 'uzytkowe' }, warunki: 'nosnosc' },
      { obciazenie: { rodzaj: 'sila', x: 0.4 * L }, pochodzenie: { rodzaj: 'stale' }, warunki: 'nosnoscIUzytkowalnosc' },
    ];
    for (const p of pytania) wolaj(`ileUniesie ${p.warunki}`, () => ileUniesie(projekt, p));
    wolaj('ileUniesieIstniejaca', () => ileUniesieIstniejaca(projekt, pytania[0]!, ['beton', 'stal', 'strzemiona', 'pretyGorne', 'zakotwienie']));
  }
  const model = wolaj('zbudujModel', () => zbudujModel(projekt), false);
  if (!model) return { usterki, policzony };
  for (const materialy of ['srednie', 'obliczeniowe'] as const) {
    for (const s of model.sekcje) for (const strona of ['dol', 'gora'] as const) wolaj(`krzywaMK ${materialy}`, () => krzywaMK(model, s, strona, materialy));
    const p = wolaj(`proba ${materialy}`, () => probaModelu(model, { materialy }));
    if (!p?.ok || materialy === 'obliczeniowe' || !wolne.pekniecie) continue;
    const ruch = wolaj('ruchZniszczenia', () => ruchZniszczenia(model, p.proba));
    if (!ruch) continue;
    wolaj('ksztaltyCzesci', () => ksztaltyCzesci(model, ruch, p.proba.kroki.at(-1)!.pola));
    wolaj('odłamki', () => ruch.odlamki.map((o) => polozenieOdlamka(o, ruch.czas)));
  }
  return { usterki, policzony };
}

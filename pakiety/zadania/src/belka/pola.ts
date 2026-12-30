/** Liczby przy belce, które wykładowca może kliknąć i zmieniać, i wzory, które z tego powstają. */
import { KLASY_BETONU, type Obciazenie, type Projekt } from '@strzemie/silnik';
import type { Parametr } from '../format.ts';
import { odczytaj, wstaw } from '../sciezki.ts';
import { symbole, zaokraglij, type Wartosc } from '../wzor.ts';
import { dlugosci, wzoryPolozen, type Dlugosc } from './geometria.ts';

export interface Pole {
  id: string;
  grupa: 'dlugosc' | 'obciazenie' | 'przekroj' | 'materialy';
  nazwa: string;
  jednostka: string;
  /** Proponowany symbol na kartce i we wzorach. */
  symbol: string;
  wartosc: number | string;
  /** Zakres na start, zaraz po kliknięciu. */
  propozycja: Pick<Parametr, 'od' | 'do' | 'co' | 'z'>;
  /** Wybiera się z tej listy, a nie z zakresu. */
  opcje?: readonly (number | string)[];
  /** Pola projektu, które dostają tę wartość wprost. Długości mają je wyliczane razem. */
  sciezki: readonly string[];
  /** Miejsce wymiaru na belce. */
  dlugosc?: Dlugosc;
  /** Którego obciążenia dotyczy. */
  obciazenie?: string;
}

const SREDNICE = [10, 12, 14, 16, 20, 25, 28, 32] as const;
const BETONY = KLASY_BETONU.filter((k) => Number(k.slice(1, 3)) >= 16 && Number(k.slice(1, 3)) <= 50);

const WYMIARY: Record<string, string> = {
  b: 'Szerokość', h: 'Wysokość', bw: 'Szerokość środnika', bf: 'Szerokość półki', hf: 'Grubość półki', bg: 'Szerokość górą', bd: 'Szerokość dołem',
  hg: 'Grubość półki górnej', hd: 'Grubość półki dolnej', tw: 'Grubość ścianki', tg: 'Grubość płyty górnej', td: 'Grubość płyty dolnej',
};

/** Najbliższy okrągły krok: 1, 2, 5, 10, 20 i tak dalej. */
function ladnyKrok(v: number): number {
  const rzad = 10 ** Math.floor(Math.log10(v));
  const odleglosc = (k: number) => Math.abs(Math.log(k / v));
  return [1, 2, 5, 10].map((m) => m * rzad).reduce((a, b) => (odleglosc(b) < odleglosc(a) ? b : a));
}

function zakres(wartosc: number, co: number, krokow: number): Pole['propozycja'] {
  const od = [krokow, 2, 1, 0].map((n) => zaokraglij(wartosc - n * co)).find((v) => v > 0) ?? wartosc;
  return { od, do: zaokraglij(wartosc + krokow * co), co };
}

const zakresObciazenia = (v: number): Pole['propozycja'] => {
  if (v === 0) return { od: 1, do: 5, co: 1 };
  const co = ladnyKrok(Math.abs(v) / 10);
  const pol = Math.max(3, Math.round((0.3 * Math.abs(v)) / co));
  const srodek = Math.round(v / co) * co;
  return { od: zaokraglij(srodek - pol * co), do: zaokraglij(srodek + pol * co), co: zaokraglij(co) };
};

/** Wartość i dwie sąsiednie z listy. */
function sasiednie(lista: readonly (number | string)[], v: number | string): (number | string)[] {
  const i = lista.findIndex((q) => q === v);
  return i < 0 ? [v, ...lista.slice(0, 2)] : lista.slice(Math.max(i - 1, 0), i + 2);
}

function polaObciazenia(o: Obciazenie, i: number): Pole[] {
  const nazwa = o.nazwa || 'Obciążenie';
  const pole = (klucze: string[], symbol: string, wartosc: number, jednostka: string, dopisek = ''): Pole => ({
    id: `obciazenia.${i}.${klucze[0]}`, grupa: 'obciazenie', nazwa: nazwa + dopisek, jednostka, symbol, wartosc, obciazenie: o.id,
    propozycja: zakresObciazenia(wartosc), sciezki: klucze.map((k) => `obciazenia.${i}.${k}`),
  });
  const zKoncami = (a: string, b: string, q1: number, q2: number, symbol: string, jednostka: string): Pole[] => {
    if (q1 === q2) return [pole([a, b], symbol, q1, jednostka)];
    return [...(q1 === 0 ? [] : [pole([a], symbol, q1, jednostka, ', na początku')]), ...(q2 === 0 ? [] : [pole([b], symbol, q2, jednostka, ', na końcu')])];
  };
  switch (o.rodzaj) {
    case 'liniowe': return zKoncami('q1', 'q2', o.q1, o.q2, o.dzialanie === 'G' ? 'g' : 'q', 'kN/m');
    case 'skrecajace_liniowe': return zKoncami('t1', 't2', o.t1, o.t2, 't', 'kNm/m');
    case 'sila': return [pole(['P'], 'P', o.P, 'kN')];
    case 'moment': return [pole(['M'], 'M', o.M, 'kNm')];
    case 'skrecajacy': return [pole(['T'], 'T', o.T, 'kNm')];
    case 'temperatura': return [pole(['roznica'], 'dT', o.roznica, '°C')];
    // Pojazd to gotowy zestaw osi, a nie jedna liczba.
    case 'pojazd': return [];
    default: return o satisfies never;
  }
}

export function pola(wzor: Projekt): Pole[] {
  const lista = dlugosci(wzor);
  const przesel = lista.filter((d) => d.rodzaj === 'przeslo').length;
  const { przekroj, materialy, zbrojenie } = wzor;
  const dolne = zbrojenie.prety.flatMap((g, i) => (g.polozenie === 'dol' ? [{ i, srednica: g.srednica }] : []));
  const milimetry = (id: string, nazwa: string, symbol: string, wartosc: number, co: number, krokow: number): Pole =>
    ({ id, grupa: 'przekroj', nazwa, jednostka: 'mm', symbol, wartosc, propozycja: zakres(wartosc, co, krokow), sciezki: [id] });
  return [
    ...lista.map((d, i): Pole => ({
      id: d.id, grupa: 'dlugosc', nazwa: d.nazwa, jednostka: 'm', wartosc: d.wartosc, sciezki: [], dlugosc: d,
      symbol: d.rodzaj === 'miejsce' ? 'a' : przesel === 1 ? 'L' : `L${i + 1}`,
      propozycja: d.rodzaj === 'przeslo' && d.wartosc >= 3 ? zakres(d.wartosc, 0.25, 4) : zakres(d.wartosc, 0.1, 3),
    })),
    ...wzor.obciazenia.flatMap(polaObciazenia),
    ...Object.entries(przekroj).flatMap(([k, v]) => (typeof v === 'number' && v > 0 && WYMIARY[k] ? [milimetry(`przekroj.${k}`, WYMIARY[k], k, v, k.startsWith('h') && v < 300 ? 10 : v >= 200 ? 50 : 10, 2)] : [])),
    { id: 'materialy.beton', grupa: 'materialy', nazwa: 'Beton', jednostka: '', symbol: 'beton', wartosc: materialy.beton, opcje: BETONY, propozycja: { z: sasiednie(BETONY, materialy.beton) }, sciezki: ['materialy.beton'] },
    milimetry('zbrojenie.otulina', 'Otulina', 'c', zbrojenie.otulina, 5, 1),
    ...(dolne.length > 0 ? [{
      id: `zbrojenie.prety.${dolne[0]!.i}.srednica`, grupa: 'materialy' as const, nazwa: 'Średnica prętów dolnych', jednostka: 'mm', symbol: 'fi', wartosc: dolne[0]!.srednica,
      opcje: SREDNICE, propozycja: { z: sasiednie(SREDNICE, dolne[0]!.srednica) }, sciezki: dolne.map(({ i }) => `zbrojenie.prety.${i}.srednica`),
    }] : []),
  ];
}

/** Symbol parametru po nazwie klikniętego pola. */
export type Wybor = Record<string, string>;

/** `dane` do pliku zadania z klikniętych pól. */
export function daneZWyboru(wzor: Projekt, wybor: Readonly<Wybor>): Record<string, Wartosc> {
  const proste = pola(wzor).flatMap((p) => (wybor[p.id] ? p.sciezki.map((s) => [s, `=${wybor[p.id]}`] as const) : []));
  return { ...wzoryPolozen(wzor, wybor), ...Object.fromEntries(proste) };
}

/**
 * Odwrotnie: które pola są zmienne w pliku. Wzory, które powstały z klikania, dają się odczytać z wartości, bo przęsło zmienia się dokładnie
 * o tyle co parametr. `wlasne` to wzory napisane ręcznie, których klikanie by nie ułożyło. Zostają w pliku bez zmian.
 */
export function wyborZDanych(wzor: Projekt, dane: Readonly<Record<string, Wartosc>>, parametry: Readonly<Record<string, Parametr>>): { wybor: Wybor; wlasne: Record<string, Wartosc> } {
  const liczbowe = Object.keys(parametry).filter((s) => parametry[s]!.z?.every((v) => typeof v === 'number') ?? true);
  // Wartości, których nie da się pomylić: każda inna i żadna nie jest sumą pozostałych.
  const proba = (oIle: number, zmieniony?: string) => Object.fromEntries(Object.keys(parametry).map((s, i) => [s, liczbowe.includes(s) ? 3 + i * 1.7 + (s === zmieniony ? oIle : 0) : 'x']));
  const odczyt = (sciezki: Readonly<Record<string, Wartosc>>, p: Readonly<Record<string, Wartosc>>) => {
    const projekt = wstaw(wzor, sciezki, p);
    return (s: string) => odczytaj(projekt, s);
  };
  const baza = odczyt(dane, proba(0));
  const wybor: Wybor = {};
  for (const p of pola(wzor)) {
    if (!p.dlugosc) {
      const zapisy = new Set(p.sciezki.map((s) => dane[s]));
      const [zapis] = zapisy;
      const [s] = zapis === undefined ? [] : symbole(zapis);
      if (zapisy.size === 1 && s && zapis === `=${s}`) wybor[p.id] = s;
      continue;
    }
    const dl = p.dlugosc;
    const koniec = (x: number) => miejsceNaBelce(wzor, x, p.id);
    const [a, b] = [koniec(dl.od), koniec(dl.do)];
    const mierz = (czytaj: (s: string) => unknown) => wartoscMiejsca(b, czytaj) - wartoscMiejsca(a, czytaj);
    const zalezne = liczbowe.filter((s) => Math.abs(mierz(odczyt(dane, proba(1, s))) - mierz(baza)) > 1e-6);
    const [s] = zalezne;
    if (zalezne.length === 1 && s && Math.abs(mierz(baza) - Number(proba(0)[s])) < 1e-3) wybor[p.id] = s;
  }
  const zlozone = odczyt(daneZWyboru(wzor, wybor), proba(0));
  const wlasne = Object.fromEntries(Object.entries(dane).filter(([s]) => {
    const [x, y] = [baza(s), zlozone(s)];
    return typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) > 2e-3 : x !== y;
  }));
  return { wybor, wlasne };
}

/** Pole projektu, w którym zapisane jest to miejsce na belce. null = początek belki, zawsze zero. */
function miejsceNaBelce(wzor: Projekt, x: number, id: string): string | null {
  const rowne = (v: number) => Math.abs(v - x) < 1e-6;
  if (rowne(0)) return null;
  const nr = wzor.belka.podpory.findIndex((p) => rowne(p.x));
  if (nr >= 0) return `belka.podpory.${nr}.x`;
  return rowne(wzor.belka.dlugosc) ? 'belka.dlugosc' : id.slice('miejsce:'.length);
}
const wartoscMiejsca = (sciezka: string | null, czytaj: (s: string) => unknown): number => (sciezka === null ? 0 : Number(czytaj(sciezka)));

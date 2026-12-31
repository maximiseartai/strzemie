/** Krótkie zapisy układów do testów i generator losowych ram. */
import { losowe } from '../../silnik/testy/pomoc.ts';
import type { Przypadek } from '@strzemie/silnik';
import {
  OGRANICZENIA, policzUklad, przypadkiElementu, RUCHY, skrajne, stanTeraz, zUklad, type KoniecPreta, type ObciazenieUkladu, type PodporaWezla, type Policzony, type Pret, type PrzekrojUkladu,
  type Ruch, type Uklad, type Wielkosc, type Wezel,
} from '../src/index.ts';

export { losowe };

/** Podpora, która trzyma podane ruchy, a liczba przy ruchu to sztywność sprężyny. */
export const trzyma = (ruchy: Partial<Record<Ruch, true | number>>, obrot?: PodporaWezla['obrot']): PodporaWezla => ({
  wiezy: Object.fromEntries(RUCHY.map((r) => {
    const v = ruchy[r];
    return [r, v === undefined ? 'wolny' : v === true ? 'zablokowany' : { sztywnosc: v }];
  })) as PodporaWezla['wiezy'],
  ...(obrot && { obrot }),
});
export const PRZEGUB = trzyma({ x: true, y: true, z: true });
export const WALEK = trzyma({ y: true });
export const UTWIERDZENIE = trzyma({ x: true, y: true, z: true, wokolX: true, wokolY: true, wokolZ: true });

export const w = (id: string, x: number, y: number, podpora?: PodporaWezla, z = 0): Wezel => ({ id, x, y, z, ...(podpora && { podpora }) });
export const p = (id: string, od: string, dokad: string, reszta: Partial<Pret> = {}): Pret => ({ id, od, do: dokad, przekroj: '1', ...reszta });
export const HAK: KoniecPreta = { obrot: 'wolny' };

/** Obciążenie bez pisania przypadku: domyślnie wszystkie są w jednym. */
type Skrot<T> = T extends { przypadek: string } ? Omit<T, 'id' | 'przypadek'> & { id?: string; przypadek?: string } : never;
export type Obc = Skrot<ObciazenieUkladu>;

export interface Skladniki {
  wezly: Wezel[];
  prety: Pret[];
  obciazenia?: Obc[];
  /** Typy prętów po kolei: '1', '2'... Brak = jeden, EI = 10 000 kNm², nierozciągliwy. */
  typy?: Partial<Extract<PrzekrojUkladu, { rodzaj: 'sztywnosc' }>>[];
  reszta?: Partial<Uklad>;
}

export const EI = 10_000;

/** Płaski, o ile `reszta.ruchy` nie mówi inaczej. */
export function uklad({ wezly, prety, obciazenia = [], typy = [{}], reszta = {} }: Skladniki): Uklad {
  const lista = obciazenia.map((o, i) => ({ id: `o${i + 1}`, przypadek: 'P', ...o }));
  return zUklad.parse({
    rodzaj: 'uklad', wersja: 2, nazwa: 'test', ruchy: [...OGRANICZENIA.plaski], wezly, prety, materialy: [],
    przekroje: typy.map((t, i) => ({ id: String(i + 1), rodzaj: 'sztywnosc', EI, ...t })),
    przypadki: [...new Set(['P', ...lista.map((o) => o.przypadek)])].map((id) => ({ id, nazwa: id, dzialanie: 'G' })),
    obciazenia: lista, ...reszta,
  } satisfies Record<keyof Omit<Uklad, 'scinanie' | 'zapis' | 'laczniki' | 'kombinacje' | 'obwiednia' | 'klimat' | 'elementy' | 'zaczatek' | 'agent'>, unknown>);
}

export function policz(u: Uklad): Policzony {
  const wynik = policzUklad(u);
  if (!wynik.ok) throw new Error(wynik.uwagi.map((q) => q.tresc).join(' '));
  return wynik;
}

/** Wynik układu z jednym stanem i czytanie po nazwach. */
export function stoi(u: Uklad) {
  const wynik = policz(u);
  const stan = stanTeraz(wynik);
  const { numerPreta, numerWezla } = wynik.model;
  const naKoncu = (id: string, q: Wielkosc, koniec: 'od' | 'do'): number => {
    const nr = numerPreta.get(id)!;
    const k = stan.konce.subarray(12 * nr, 12 * nr + 12);
    // Znaki z równowagi końca pręta, więc to liczby niezależne od wielomianów.
    const od = { N: -k[0]!, V: k[1]!, Vbok: -k[2]!, T: -k[3]!, Mbok: -k[4]!, M: -k[5]! } as Record<Wielkosc, number>;
    const dokad = { N: k[6]!, V: -k[7]!, Vbok: k[8]!, T: k[9]!, Mbok: k[10]!, M: k[11]! } as Record<Wielkosc, number>;
    return (koniec === 'od' ? od : dokad)[q];
  };
  return {
    wynik, stan,
    od: (id: string, q: Wielkosc) => naKoncu(id, q, 'od'),
    do: (id: string, q: Wielkosc) => naKoncu(id, q, 'do'),
    skrajne: (id: string, q: Wielkosc) => skrajne(wynik, stan, numerPreta.get(id)!, q),
    /** m albo rad. */
    ruch: (id: string, r: Ruch) => stan.ruch[6 * numerWezla.get(id)! + RUCHY.indexOf(r)]!,
    reakcja: (id: string, r: Ruch) => stan.reakcje[6 * numerWezla.get(id)! + RUCHY.indexOf(r)]!,
  };
}

export function silyBezOdmowy(...argumenty: Parameters<typeof przypadkiElementu>): readonly Przypadek[] {
  const sily = przypadkiElementu(...argumenty);

  if (!sily.ok) throw new Error(sily.uwagi.map((q) => q.tresc).join(' '));

  return sily.przypadki;
}

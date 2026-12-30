/** Linie wpływu: co jest wybrane, gdzie stoi siła i jak to nazwać. Rachunek jest w silniku. */
import { create } from 'zustand';
import { liniaWplywu, trzyma, type LiniaWplywu, type Model, type Projekt, type Ustawienie, type WielkoscWplywu } from '@strzemie/silnik';
import { liczba, zapis, type Wielkosc } from '../format.ts';
import { useAnaliza, useRzut } from '../stan/analiza.ts';
import { wskazX } from '../stan/widok.ts';

/** `M` i `V` dotyczą wskazanego przekroju, a `R:A` i `Mu:A` podpory A. */
export type KluczWplywu = 'M' | 'V' | `R:${string}` | `Mu:${string}`;

interface StanWplywu {
  otwarte: boolean;
  klucz: KluczWplywu;
  /** Gdzie stoi siła 1 kN, m. null = nikt jej jeszcze nie ruszył. */
  sila: number | null;
  /** Zamiast siły leży obciążenie rozłożone tam, gdzie linia ma ten znak. */
  rozlozone: 1 | -1 | null;
}

export const useWplyw = create<StanWplywu>(() => ({ otwarte: false, klucz: 'M', sila: null, rozlozone: null }));

export function przelaczWplyw(): void {
  // Mysz stoi nad wykresami, więc wskazuje miejsce, którego nikt nie wybrał na przekrój.
  wskazX(null);
  useWplyw.setState((s) => ({ otwarte: !s.otwarte }));
}

/** Czy ta belka ma linie wpływu. Z góry ich nie ma, bo siła działa w pionie. */
export function useMaLinieWplywu(): boolean {
  const [wynik, rzut] = [useAnaliza(), useRzut()];
  return rzut === 'boku' && wynik.ok && liniaWplywu(wynik.model, { rodzaj: 'M', x: 0 }) !== null;
}

export function useWidacWplyw(): boolean {
  const [ma, otwarte] = [useMaLinieWplywu(), useWplyw((s) => s.otwarte)];
  return ma && otwarte;
}

const WEDLUG_RODZAJU: Record<'M' | 'V' | 'R' | 'Mu', { wynik: Extract<Wielkosc, 'moment' | 'sila'>; plus: string; minus: string }> = {
  M: { wynik: 'moment', plus: 'Najbardziej rozciąga dół', minus: 'Najbardziej rozciąga górę' },
  V: { wynik: 'sila', plus: 'Największa dodatnia', minus: 'Największa ujemna' },
  R: { wynik: 'sila', plus: 'Najmocniej dociska', minus: 'Najmocniej odrywa' },
  Mu: { wynik: 'moment', plus: 'Największy zgodnie z zegarem', minus: 'Największy przeciwnie do zegara' },
};

export interface OpisWplywu {
  klucz: KluczWplywu;
  rodzaj: 'M' | 'V' | 'R' | 'Mu';
  idPodpory: string | null;
  etykieta: string;
  /** Litera z indeksem po podkreśleniu, jak w całym programie. */
  symbol: string;
  wynik: 'moment' | 'sila';
  plus: string;
  minus: string;
}

/** Wszystko, o co można zapytać w tej belce, od najczęstszego. */
export function opisyWplywu({ belka }: Projekt): OpisWplywu[] {
  const podpory = [...belka.podpory].sort((a, b) => a.x - b.x);
  const opis = (rodzaj: OpisWplywu['rodzaj'], idPodpory: string | null, etykieta: string, symbol: string): OpisWplywu =>
    ({ klucz: (idPodpory === null ? rodzaj : `${rodzaj}:${idPodpory}`) as KluczWplywu, rodzaj, idPodpory, etykieta, symbol, ...WEDLUG_RODZAJU[rodzaj] });
  return [
    opis('M', null, 'Moment w przekroju', 'M'),
    opis('V', null, 'Siła poprzeczna w przekroju', 'V'),
    ...podpory.filter((p) => trzyma(p.wiezy.pion)).map((p) => opis('R', p.id, `Reakcja ${p.id}`, `R_${p.id}`)),
    ...podpory.filter((p) => trzyma(p.wiezy.obrot)).map((p) => opis('Mu', p.id, `Moment podpory ${p.id}`, `M_${p.id}`)),
  ];
}

export function policzLinie(model: Model, { rodzaj, idPodpory }: OpisWplywu, x: number): LiniaWplywu | null {
  const w: WielkoscWplywu = rodzaj === 'M' || rodzaj === 'V' ? { rodzaj, x } : { rodzaj, idPodpory: idPodpory! };
  return liniaWplywu(model, w);
}

/** Łamana linii: kreska ma dwa końce, a krzywa tyle punktów, żeby nie było widać boków. */
const PUNKTOW_KRZYWEJ = 24;
export function punktyLinii(linia: LiniaWplywu): [x: number, wartosc: number][] {
  return linia.flatMap(({ od, do: dokad, a }) => {
    const ile = a[2] === 0 && a[3] === 0 ? 1 : PUNKTOW_KRZYWEJ;
    return Array.from({ length: ile + 1 }, (_, i): [number, number] => {
      const t = ((dokad - od) * i) / ile;
      return [od + t, a[0] + t * (a[1] + t * (a[2] + t * a[3]))];
    });
  });
}

/** Krótkie belki i siły mają rzędne poniżej jedności, więc trzecia cyfra jest potrzebna, żeby dało się je porównać z kartką. */
export const miejscaRzednej = (najwieksza: number): number => (najwieksza < 1.05 ? 3 : 2);

export function gdzieSila({ x, strona }: Ustawienie['sila']): string {
  const miejsce = `${liczba(x, 'polozenie')}\u202fm`;
  return strona === null ? `w ${miejsce}` : strona === 'prawa' ? `tuż za ${miejsce}` : `tuż przed ${miejsce}`;
}

export function gdzieRozlozone(odcinki: Ustawienie['odcinki']): string {
  const zakresy = odcinki.map((o) => `${liczba(o.od, 'polozenie')}–${liczba(o.do, 'polozenie')}`);
  return `${[zakresy.slice(0, -1).join(', '), zakresy.at(-1)].filter(Boolean).join(' i ')}\u202fm`;
}

/** Wynik od 1 kN albo 1 kN/m, z tyloma cyframi co rzędne. */
export const zapiszWynikSily = (v: number, miejsca: number, wynik: OpisWplywu['wynik']): string => `${zapis(v, miejsca)}\u202f${wynik === 'moment' ? 'kNm' : 'kN'}`;

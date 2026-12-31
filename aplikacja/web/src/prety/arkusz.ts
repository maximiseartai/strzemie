/** Podział rysunku i wykazu na kartki. Wszystkie wysokości są znane z góry, więc kartka nigdy nie ucina treści. */
import { rysunekPozycji, type ElementRysunku, type Model, type Pozycja, type SpisStali, type Wykaz } from '@strzemie/silnik';
import { PISMO } from '../ui/etykiety.ts';
import { rozmiarKresek, type RozmiarKresek } from './Kreski.tsx';
import { dlugoscRysunku, SZEROKOSC_BRZEGOW, ulozPrzekroj, ulozWidok, type Przekroj, type UkladWidoku } from './uklad.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export type Format = 'A4' | 'A3' | 'A2' | 'A1';

/** 96 pikseli na cal, tak jak w druku. */
export const MM = 96 / 25.4;
/** Kartka leżąca, mm. */
export const KARTKA: Record<Format, { szerokosc: number; wysokosc: number }> = { A4: { szerokosc: 297, wysokosc: 210 }, A3: { szerokosc: 420, wysokosc: 297 }, A2: { szerokosc: 594, wysokosc: 420 }, A1: { szerokosc: 841, wysokosc: 594 } };
export const MARGINES = 12;
/** Nagłówek z nazwą, mm. */
export const PASEK = 10;
/** Stopka ze skalą, mm. Od A3 stoi w niej tabelka rysunkowa, a na A4 zabrałaby miejsce rysunkowi. */
export const stopka = (format: Format): number => (format === 'A4' ? PASEK : 32);
/** Pas na obwiednię momentów, mm. */
const wysObwiedni = (format: Format): number => (format === 'A4' ? 34 : 45);
export const ODSTEP = 16;
/** Wiersz z kształtem pręta oraz nagłówek i suma, px. */
export const WYS_POZYCJI = 52;
export const WYS_WIERSZA = 22;
export const WIERSZE_NAGLOWKA = 2;

export const WIERSZE_SUM = 4;

const SZER_WYKAZU = { bezSrednic: 390, srednicy: 76, naglowkaSrednic: 102 } as const;

export const wysokoscWykazu = (ile: number, zSumami: boolean): number => (WIERSZE_NAGLOWKA + (zSumami ? WIERSZE_SUM : 0)) * WYS_WIERSZA + ile * WYS_POZYCJI;

export const szerokoscWykazu = ({ sumy }: Pick<SpisStali, 'sumy'>): number => SZER_WYKAZU.bezSrednic + Math.max(sumy.length * SZER_WYKAZU.srednicy, SZER_WYKAZU.naglowkaSrednic);

const SKALE = [10, 20, 25, 50, 100, 200, 500] as const;
/** Przekrój, który zajmuje więcej niż tyle, zabiera miejsce wykazowi, mm. */
const NAJWIEKSZY_PRZEKROJ = { szerokosc: 100, wysokosc: 60 };

export type Czesc =
  | { rodzaj: 'widok' }
  | { rodzaj: 'przekroje'; rzad: readonly Rysunek[] }
  | { rodzaj: 'wykaz'; od: number; do: number; zSumami: boolean; obok: readonly Rysunek[] };

export type Rysunek = RozmiarKresek & (
  | { readonly rodzaj: 'przekroj'; readonly przekroj: Przekroj }
  | { readonly rodzaj: 'pozycja'; readonly pozycja: Pozycja; readonly elementy: readonly ElementRysunku[] }
);

export function wRzedach<T extends RozmiarKresek>(rysunki: readonly T[], szerokosc: number): (readonly T[])[] {
  const rzedy: T[][] = [];
  let wolne = 0;

  for (const r of rysunki) {
    if (rzedy.length === 0 || r.szerokosc > wolne) {
      rzedy.push([]);
      wolne = szerokosc;
    }

    wymagane(rzedy.at(-1), 'rząd').push(r);
    wolne -= r.szerokosc + ODSTEP;
  }

  return rzedy;
}

export const wysokoscRzedu = (rzad: readonly RozmiarKresek[]): number => Math.max(0, ...rzad.map((r) => r.wysokosc));

const szerokoscRzedu = (rzad: readonly RozmiarKresek[]): number => rzad.reduce((s, r) => s + r.szerokosc + ODSTEP, 0);

export interface Arkusze {
  widok: UkladWidoku;
  /** Mianowniki skali. `skale` to te, w których widok mieści się na kartce, od największego rysunku. */
  skale: readonly number[];
  skalaWidoku: number;
  skalaPrzekrojow: number;
  kartki: Czesc[][];
}

export const wnetrze = (format: Format): { szerokosc: number; wysokosc: number } => ({
  szerokosc: (KARTKA[format].szerokosc - 2 * MARGINES) * MM, wysokosc: (KARTKA[format].wysokosc - 2 * MARGINES - PASEK - stopka(format)) * MM,
});

export interface OpcjeWydruku {
  /** Mianownik skali widoku. Brak albo skala, która się nie mieści = największa możliwa. */
  skala?: number | null;
  zObwiednia?: boolean;
}

export function zlozArkusze(model: Model, wykaz: Wykaz, przekroje: readonly Przekroj[], format: Format, { skala = null, zObwiednia = false }: OpcjeWydruku = {}): Arkusze {
  const { szerokosc: W, wysokosc: H } = wnetrze(format);
  const uloz = (s: number, obwiednia: boolean) => ulozWidok(model, wykaz, { szerokosc: W, skala: MM / s, obwiednia: obwiednia ? wysObwiedni(format) * MM : 0 });
  const pasujace = (obwiednia: boolean) => SKALE.filter((s) => (dlugoscRysunku(model, wykaz) * MM) / s + SZEROKOSC_BRZEGOW <= W && uloz(s, obwiednia).wysokosc <= H);
  // Przy wielu rzędach prętów na małej kartce obwiednia ustępuje im miejsca, bo rysunku bez prętów nikt nie potrzebuje.
  const zNia = zObwiednia && pasujace(true).length > 0;
  const widokW = (s: number) => uloz(s, zNia);
  const wszystkie = pasujace(zNia);
  const skale = wszystkie.length > 0 ? wszystkie : [wymagane(SKALE.at(-1), 'skala')];
  const skalaWidoku = skale.find((s) => s === skala) ?? wymagane(skale[0], 'skala');
  const widok = widokW(skalaWidoku);

  const { h, szerokoscCalkowita: { od, do: dokad } } = model.geometria;
  const skalaPrzekrojow = SKALE.find((s) => (dokad - od) / s <= NAJWIEKSZY_PRZEKROJ.szerokosc && h / s <= NAJWIEKSZY_PRZEKROJ.wysokosc) ?? wymagane(SKALE.at(-1), 'skala');
  const pxNaMm = MM / skalaPrzekrojow;
  const { szerokosc: szerPrzekroju, wysokosc: wysPrzekroju } = ulozPrzekroj(model, pxNaMm);

  const rysunki: readonly Rysunek[] = [
    ...przekroje.map((przekroj): Rysunek => ({ rodzaj: 'przekroj', przekroj, szerokosc: szerPrzekroju, wysokosc: wysPrzekroju })),
    ...wykaz.pozycje.filter((p) => p.rodzaj !== 'pret').map((pozycja): Rysunek => {
      const elementy = rysunekPozycji(pozycja, PISMO / pxNaMm);

      return { rodzaj: 'pozycja', pozycja, elementy, ...rozmiarKresek(elementy, pxNaMm) };
    }),
  ];


  const kartki: Czesc[][] = [[]];
  let wolne = H;
  const nowaKartka = () => {
    kartki.push([]);
    wolne = H;
  };
  const poloz = (czesc: Czesc, wysokosc: number) => {
    if (wysokosc > wolne && wymagane(kartki.at(-1), 'kartka').length > 0) nowaKartka();
    wymagane(kartki.at(-1), 'kartka').push(czesc);
    wolne -= wysokosc + ODSTEP;
  };

  poloz({ rodzaj: 'widok' }, widok.wysokosc);
  const n = wykaz.pozycje.length;
  const razem = Math.max(wysokoscRzedu(rysunki), wysokoscWykazu(n, true));

  if (szerokoscRzedu(rysunki) + szerokoscWykazu(wykaz) <= W && razem <= H) {
    poloz({ rodzaj: 'wykaz', od: 0, do: n, zSumami: true, obok: rysunki }, razem);
    return { widok, skale, skalaWidoku, skalaPrzekrojow, kartki };
  }

  for (const rzad of wRzedach(rysunki, W)) poloz({ rodzaj: 'przekroje', rzad }, wysokoscRzedu(rzad));

  for (let i = 0; i < n;) {
    // Sam nagłówek z jedną pozycją na dole kartki wygląda jak pomyłka.
    if (wolne < wysokoscWykazu(Math.min(2, n - i), n - i <= 2)) nowaKartka();
    const zmiesciSie = Math.floor((wolne - WIERSZE_NAGLOWKA * WYS_WIERSZA) / WYS_POZYCJI);
    const reszta = n - i;
    const calosc = wysokoscWykazu(reszta, true) <= wolne;
    // Sumy nie mogą zostać same na następnej kartce, więc ostatnia pozycja idzie razem z nimi.
    const ile = calosc ? reszta : Math.max(1, Math.min(zmiesciSie, reszta - 1));
    poloz({ rodzaj: 'wykaz', od: i, do: i + ile, zSumami: calosc, obok: [] }, wysokoscWykazu(ile, calosc));
    i += ile;
    if (i < n) nowaKartka();
  }
  return { widok, skale, skalaWidoku, skalaPrzekrojow, kartki };
}

/** Podział rysunku i wykazu na kartki. Wszystkie wysokości są znane z góry, więc kartka nigdy nie ucina treści. */
import type { Model, Wykaz } from '@strzemie/silnik';
import { dlugoscRysunku, SZEROKOSC_BRZEGOW, ulozPrzekroj, ulozWidok, type Przekroj, type UkladWidoku } from './uklad.ts';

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
/** Najwęższy wykaz, w którym nic się nie łamie, px. */
const SZER_WYKAZU = 600;

const SKALE = [10, 20, 25, 50, 100, 200, 500] as const;
/** Przekrój, który zajmuje więcej niż tyle, zabiera miejsce wykazowi, mm. */
const NAJWIEKSZY_PRZEKROJ = { szerokosc: 100, wysokosc: 60 };

export type Czesc =
  | { rodzaj: 'widok' }
  | { rodzaj: 'przekroje'; przekroje: readonly Przekroj[] }
  | { rodzaj: 'wykaz'; od: number; do: number; zSumami: boolean; obok: readonly Przekroj[] };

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
  const skale = wszystkie.length > 0 ? wszystkie : [SKALE.at(-1)!];
  const skalaWidoku = skale.find((s) => s === skala) ?? skale[0]!;
  const widok = widokW(skalaWidoku);

  const { h, szerokoscCalkowita: { od, do: dokad } } = model.geometria;
  const skalaPrzekrojow = SKALE.find((s) => (dokad - od) / s <= NAJWIEKSZY_PRZEKROJ.szerokosc && h / s <= NAJWIEKSZY_PRZEKROJ.wysokosc) ?? SKALE.at(-1)!;
  const przekroj = ulozPrzekroj(model, MM / skalaPrzekrojow);
  const wRzedzie = Math.max(1, Math.floor((W + ODSTEP) / (przekroj.szerokosc + ODSTEP)));
  const wysSum = (wykaz.sumy.length + 1) * WYS_WIERSZA;
  const wysWykazu = (ile: number, zSumami: boolean) => WYS_WIERSZA + ile * WYS_POZYCJI + (zSumami ? wysSum : 0);

  const kartki: Czesc[][] = [[]];
  let wolne = H;
  const nowaKartka = () => {
    kartki.push([]);
    wolne = H;
  };
  const poloz = (czesc: Czesc, wysokosc: number) => {
    if (wysokosc > wolne && kartki.at(-1)!.length > 0) nowaKartka();
    kartki.at(-1)!.push(czesc);
    wolne -= wysokosc + ODSTEP;
  };

  poloz({ rodzaj: 'widok' }, widok.wysokosc);
  const n = wykaz.pozycje.length;
  const razem = Math.max(przekroj.wysokosc, wysWykazu(n, true));
  if (przekroje.length * (przekroj.szerokosc + ODSTEP) + SZER_WYKAZU <= W && razem <= H) {
    poloz({ rodzaj: 'wykaz', od: 0, do: n, zSumami: true, obok: przekroje }, razem);
    return { widok, skale, skalaWidoku, skalaPrzekrojow, kartki };
  }
  for (let i = 0; i < przekroje.length; i += wRzedzie) poloz({ rodzaj: 'przekroje', przekroje: przekroje.slice(i, i + wRzedzie) }, przekroj.wysokosc);
  for (let i = 0; i < n;) {
    // Sam nagłówek z jedną pozycją na dole kartki wygląda jak pomyłka.
    if (wolne < wysWykazu(Math.min(2, n - i), n - i <= 2)) nowaKartka();
    const zmiesciSie = Math.floor((wolne - WYS_WIERSZA) / WYS_POZYCJI);
    const reszta = n - i;
    const calosc = wysWykazu(reszta, true) <= wolne;
    // Sumy nie mogą zostać same na następnej kartce, więc ostatnia pozycja idzie razem z nimi.
    const ile = calosc ? reszta : Math.max(1, Math.min(zmiesciSie, reszta - 1));
    poloz({ rodzaj: 'wykaz', od: i, do: i + ile, zSumami: calosc, obok: [] }, wysWykazu(ile, calosc));
    i += ile;
    if (i < n) nowaKartka();
  }
  return { widok, skale, skalaWidoku, skalaPrzekrojow, kartki };
}

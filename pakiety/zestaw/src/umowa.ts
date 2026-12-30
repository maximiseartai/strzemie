/**
 * Umowa z algorytmem uproszczonym: jedna funkcja `oblicz(b: Wejscie): Wyjscie` na płaskich liczbach, bez importów, pętli i tablic.
 * Tyle samo widzi LLM w danych, a wszystkie wyniki silnika da się policzyć z tych piętnastu liczb.
 */
import type { Rekord } from './rekord.ts';

export const WEJSCIA = [
  'b_mm', 'h_mm', 'd_mm', 'd2_mm', 'f_ck_mpa', 'as_dol_mm2', 'as_gora_mm2', 'asw_s_mm2_m', 'n_ciec_strz', 'fi_dol_mm', 'fi_strz_mm',
  's_strz_mm', 'c_nom_mm', 'l_eff_mm', 'm_qp_knm',
] as const satisfies readonly (keyof Rekord)[];
export type NazwaWejscia = (typeof WEJSCIA)[number];
export type Wejscie = Record<NazwaWejscia, number>;

export const WIELKOSCI = ['m_rd_knm', 'v_rd_kn', 't_rd_knm', 'w_k_mm', 'f_mm'] as const satisfies readonly (keyof Rekord)[];
export type Wielkosc = (typeof WIELKOSCI)[number];
export type Wyjscie = Record<Wielkosc, number>;

export type Oblicz = (b: Wejscie) => Wyjscie;

/** Po której stronie leży niebezpieczeństwo. Zawyżona nośność i zaniżona rysa lub ugięcie są niebezpieczne. */
export const OPIS_WIELKOSCI: Record<Wielkosc, { nazwa: string; jednostka: string; niebezpieczne: 'zawyzenie' | 'zanizenie' }> = {
  m_rd_knm: { nazwa: 'Zginanie', jednostka: 'kNm', niebezpieczne: 'zawyzenie' },
  v_rd_kn: { nazwa: 'Ścinanie', jednostka: 'kN', niebezpieczne: 'zawyzenie' },
  t_rd_knm: { nazwa: 'Skręcanie', jednostka: 'kNm', niebezpieczne: 'zawyzenie' },
  w_k_mm: { nazwa: 'Rysa', jednostka: 'mm', niebezpieczne: 'zanizenie' },
  f_mm: { nazwa: 'Ugięcie', jednostka: 'mm', niebezpieczne: 'zanizenie' },
};

/** A: same dane, bez słowa o betonie. B: dane i mechanika. C: mechanika bez danych, kontrola pamięci modelu. */
export const WARIANTY = ['A', 'B', 'C'] as const;
export type Wariant = (typeof WARIANTY)[number];

/** Nazwy, którymi posługuje się kod. Kolejność odpowiada `WEJSCIA` i `WIELKOSCI`. */
export interface Nazwy {
  wejscia: readonly string[];
  wyjscia: readonly string[];
}
export const NAZWY_JAWNE: Nazwy = { wejscia: WEJSCIA, wyjscia: WIELKOSCI };
export const NAZWY_WARIANTU: Record<Wariant, Nazwy> = {
  A: { wejscia: WEJSCIA.map((_, i) => `x${i + 1}`), wyjscia: WIELKOSCI.map((_, i) => `y${i + 1}`) },
  B: NAZWY_JAWNE,
  C: NAZWY_JAWNE,
};

export const wejscieRekordu = (r: Rekord): number[] => WEJSCIA.map((k) => r[k]);

/** Tabela dla LLM: tylko wejścia i wyniki, bez numeru belki, nazwy zbioru i pól diagnostycznych. */
export function tabelaDlaLlm(rekordy: readonly Rekord[], { wejscia, wyjscia }: Nazwy): string {
  const wiersze = rekordy.map((r) => [...WEJSCIA, ...WIELKOSCI].map((k) => r[k]).join(','));
  return `${[[...wejscia, ...wyjscia].join(','), ...wiersze].join('\n')}\n`;
}

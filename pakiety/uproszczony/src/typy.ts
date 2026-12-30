/** Wejścia i wyniki algorytmów. Nazwy, kolejność i jednostki są takie jak w zestawie przykładów, pilnuje tego test. */

export const WEJSCIA = [
  'b_mm', 'h_mm', 'd_mm', 'd2_mm', 'f_ck_mpa', 'as_dol_mm2', 'as_gora_mm2', 'asw_s_mm2_m', 'n_ciec_strz', 'fi_dol_mm', 'fi_strz_mm',
  's_strz_mm', 'c_nom_mm', 'l_eff_mm', 'm_qp_knm',
] as const;
export type Wejscie = Record<(typeof WEJSCIA)[number], number>;

export const WIELKOSCI = ['m_rd_knm', 'v_rd_kn', 't_rd_knm', 'w_k_mm', 'f_mm'] as const;
export type Wielkosc = (typeof WIELKOSCI)[number];
export type Wyjscie = Record<Wielkosc, number>;

export type Wariant = 'A' | 'B' | 'C';

/** Wariant A dostał dane bez nazw: x1 do x15 to kolejne `WEJSCIA`, y1 do y5 to kolejne `WIELKOSCI`. */
export type WejscieA = Record<`x${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15}`, number>;
export type WyjscieA = Record<`y${1 | 2 | 3 | 4 | 5}`, number>;

export const naA = (b: Wejscie): WejscieA => Object.fromEntries(WEJSCIA.map((w, i) => [`x${i + 1}`, b[w]])) as WejscieA;

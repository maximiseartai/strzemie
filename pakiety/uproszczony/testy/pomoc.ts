import type { Rekord, Wielkosc } from '@strzemie/zestaw';
import { policzSzybko, type Belka, type Wynik } from '../src/index.ts';

export const STRONA = new URL('../../../aplikacja/web/src/algorytm/', import.meta.url);

export const jakWPierwszymEtapie = (b: Belka): Wynik => policzSzybko(b, undefined, 'liniowe');

export const naBelke = (r: Rekord): Belka => ({
  b: r.b_mm, h: r.h_mm, bf: r.b_mm, hf: 0, fck: r.f_ck_mpa, c: r.c_nom_mm, nDol: r.n_dol_szt, fiDol: r.fi_dol_mm, nDol2: 0, nGora: r.n_gora_szt, fiGora: r.fi_gora_mm,
  fiStrz: r.fi_strz_mm, ramiona: r.n_ciec_strz, rozstaw: r.s_strz_mm, L: r.l_eff_mm, Mqp: r.m_qp_knm, schemat: 'swobodna',
});

export const POLE_WYNIKU: Record<Wielkosc, keyof Wynik> = { m_rd_knm: 'MRd', v_rd_kn: 'VRd', t_rd_knm: 'TRd', w_k_mm: 'wk', f_mm: 'f' };

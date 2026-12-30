/**
 * Linie bazowe z research/07, rozdz. 3: proste wzory z książek i normy, które algorytm od LLM ma pobić.
 * Każda funkcja ma wszystkie stałe w środku, żeby liczba działań i stałych liczona z jej kodu była prawdziwa.
 */
import type { Wejscie, Wielkosc, Wyjscie } from './umowa.ts';

export interface LiniaBazowa {
  id: string;
  wielkosc: Wielkosc;
  nazwa: string;
  oblicz: (b: Wejscie) => Partial<Wyjscie>;
}

export const LINIE_BAZOWE: readonly LiniaBazowa[] = [
  {
    id: 'zginanie-szybki', wielkosc: 'm_rd_knm', nazwa: '0,9·d·As·fyd',
    oblicz: function oblicz(b: Wejscie) {
      return { m_rd_knm: (0.9 * b.d_mm * b.as_dol_mm2 * (500 / 1.15)) / 1e6 };
    },
  },
  {
    id: 'zginanie-szybki-limit', wielkosc: 'm_rd_knm', nazwa: 'min(0,9·d·As·fyd ; 0,372·b·d²·fcd)',
    oblicz: function oblicz(b: Wejscie) {
      return { m_rd_knm: Math.min(0.9 * b.d_mm * b.as_dol_mm2 * (500 / 1.15), (0.372 * b.b_mm * b.d_mm * b.d_mm * b.f_ck_mpa) / 1.4) / 1e6 };
    },
  },
  {
    id: 'zginanie-blok', wielkosc: 'm_rd_knm', nazwa: 'blok naprężeń z limitem strefy ściskanej',
    oblicz: function oblicz(b: Wejscie) {
      const fcd = b.f_ck_mpa / 1.4;
      const x = Math.min((b.as_dol_mm2 * (500 / 1.15)) / (b.b_mm * fcd), 0.8 * 0.617 * b.d_mm);
      return { m_rd_knm: (b.b_mm * x * fcd * (b.d_mm - x / 2)) / 1e6 };
    },
  },
  {
    id: 'scinanie-strzemiona', wielkosc: 'v_rd_kn', nazwa: 'same strzemiona, ctgθ = 2',
    oblicz: function oblicz(b: Wejscie) {
      return { v_rd_kn: (b.asw_s_mm2_m * 0.9 * b.d_mm * (500 / 1.15) * 2) / 1e6 };
    },
  },
  {
    id: 'scinanie-min', wielkosc: 'v_rd_kn', nazwa: 'min(strzemiona ; beton), ctgθ = 2',
    oblicz: function oblicz(b: Wejscie) {
      const strzemiona = (b.asw_s_mm2_m * 0.9 * b.d_mm * (500 / 1.15) * 2) / 1e6;
      const beton = (b.b_mm * 0.9 * b.d_mm * 0.6 * (1 - b.f_ck_mpa / 250) * (b.f_ck_mpa / 1.4)) / (2 + 1 / 2) / 1e3;
      return { v_rd_kn: Math.min(strzemiona, beton) };
    },
  },
  {
    id: 'skrecanie-strzemiona', wielkosc: 't_rd_knm', nazwa: 'same strzemiona, ctgθ = 1',
    oblicz: function oblicz(b: Wejscie) {
      const t = Math.max((b.b_mm * b.h_mm) / (2 * (b.b_mm + b.h_mm)), 2 * (b.h_mm - b.d_mm), 2 * b.d2_mm);
      return { t_rd_knm: (2 * (b.b_mm - t) * (b.h_mm - t) * (b.asw_s_mm2_m / b.n_ciec_strz / 1000) * (500 / 1.15)) / 1e6 };
    },
  },
  {
    id: 'skrecanie-min', wielkosc: 't_rd_knm', nazwa: 'min(strzemiona ; pręty ; beton), ctgθ = 1',
    oblicz: function oblicz(b: Wejscie) {
      const t = Math.max((b.b_mm * b.h_mm) / (2 * (b.b_mm + b.h_mm)), 2 * (b.h_mm - b.d_mm), 2 * b.d2_mm);
      const pole = (b.b_mm - t) * (b.h_mm - t);
      const strzemiona = (b.asw_s_mm2_m / b.n_ciec_strz / 1000) * (500 / 1.15);
      const prety = (2 * Math.min(b.as_dol_mm2, b.as_gora_mm2) * (500 / 1.15)) / (2 * (b.b_mm + b.h_mm - 2 * t));
      const beton = (0.6 * (1 - b.f_ck_mpa / 250) * (b.f_ck_mpa / 1.4) * t) / 2;
      return { t_rd_knm: (2 * pole * Math.min(strzemiona, prety, beton)) / 1e6 };
    },
  },
  {
    id: 'rysa-06', wielkosc: 'w_k_mm', nazwa: 'ramię 0,9·d, odkształcenie 0,6·σs/Es',
    oblicz: function oblicz(b: Wejscie) {
      const sigma = (b.m_qp_knm * 1e6) / (0.9 * b.d_mm * b.as_dol_mm2);
      const ro = b.as_dol_mm2 / (b.b_mm * 2.5 * (b.h_mm - b.d_mm));
      return { w_k_mm: ((3.4 * (b.c_nom_mm + b.fi_strz_mm) + (0.17 * b.fi_dol_mm) / ro) * 0.6 * sigma) / 200000 };
    },
  },
  {
    id: 'ugiecie-faza2', wielkosc: 'f_mm', nazwa: 'tylko przekrój zarysowany, φ = 2',
    oblicz: function oblicz(b: Wejscie) {
      const Ec = (22000 * Math.pow((b.f_ck_mpa + 8) / 10, 0.3)) / (1 + 2);
      const alfa = 200000 / Ec;
      const p = (alfa * (b.as_dol_mm2 + b.as_gora_mm2)) / b.b_mm;
      const x = Math.sqrt(p * p + (2 * alfa * (b.as_dol_mm2 * b.d_mm + b.as_gora_mm2 * b.d2_mm)) / b.b_mm) - p;
      const I = (b.b_mm * x ** 3) / 3 + alfa * b.as_dol_mm2 * (b.d_mm - x) ** 2 + alfa * b.as_gora_mm2 * (x - b.d2_mm) ** 2;
      return { f_mm: ((5 / 48) * b.m_qp_knm * 1e6 * b.l_eff_mm * b.l_eff_mm) / (Ec * I) };
    },
  },
  {
    id: 'ugiecie-zeta', wielkosc: 'f_mm', nazwa: 'interpolacja ζ w środku przęsła, φ = 2, bez skurczu',
    oblicz: function oblicz(b: Wejscie) {
      const Ec = (22000 * Math.pow((b.f_ck_mpa + 8) / 10, 0.3)) / (1 + 2);
      const alfa = 200000 / Ec;
      const p = (alfa * (b.as_dol_mm2 + b.as_gora_mm2)) / b.b_mm;
      const x = Math.sqrt(p * p + (2 * alfa * (b.as_dol_mm2 * b.d_mm + b.as_gora_mm2 * b.d2_mm)) / b.b_mm) - p;
      const I2 = (b.b_mm * x ** 3) / 3 + alfa * b.as_dol_mm2 * (b.d_mm - x) ** 2 + alfa * b.as_gora_mm2 * (x - b.d2_mm) ** 2;
      const I1 = (b.b_mm * b.h_mm ** 3) / 12;
      const Mcr = (0.3 * Math.pow(b.f_ck_mpa, 2 / 3) * I1) / (b.h_mm / 2) / 1e6;
      const zeta = b.m_qp_knm > Mcr ? 1 - 0.5 * (Mcr / b.m_qp_knm) ** 2 : 0;
      return { f_mm: ((5 / 48) * b.m_qp_knm * 1e6 * b.l_eff_mm * b.l_eff_mm * (zeta / I2 + (1 - zeta) / I1)) / Ec };
    },
  },
];

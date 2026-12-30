export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa, As = b.as_dol_mm2, asw = b.asw_s_mm2_m, fl = b.fi_dol_mm;
  const a = h - d, ta = 2 * a, bf = B * fck / 1.4;
  const nub = Math.max(0.6 - fck / 417, 0.1) * bf;
  // zginanie: stal fyd=434.8, beton fcd=fck/1.4, blok 0.8x; przy dużej ilości stali ograniczenie betonem
  const Te = Math.min(As * 434.8, bf * d);
  const m_rd_knm = Te * (d - 0.5 * Te / bf) / 1e6;
  // ścinanie: z=0.9d, cot(theta) w <1;2>, kąt z równowagi strzemion i ściskanego betonu
  const Kh = nub * 1.15;
  const v_rd_kn = 3.913e-4 * d * Math.min(2 * asw, Kh < asw ? Kh : Math.sqrt(asw * (2 * Kh - asw)));
  // skręcanie: rura po osiach prętów podłużnych
  const bk = Math.max(B - ta, 1), hk = Math.max(h - ta, 1), Ak = bk * hk;
  const Ts = Ak * asw / b.n_ciec_strz, Tl = Ak * Math.min(As, b.as_gora_mm2) * 1000 / (bk + hk);
  const t_rd_knm = 8.696e-7 * Math.min(2 * Ts, Tl, Math.sqrt(Ts * Tl), 0.3162 * nub * Ak * h / (B + h));
  // przekrój zarysowany: długotrwały stosunek modułów
  const ft = Math.pow(fck, 0.667), ae = 168 / ft, n = ae * As / (B * d);
  const x = (Math.sqrt(n * (2 + n)) - n) * d, zz = d - x / 3, hx = h - x;
  const Iu = B * h ** 3 / 12, m = b.m_qp_knm * 1e6;
  const s = (0.6 * ft * Iu / h / m) ** 2, zeta = s < 1 ? 1 - s / 2 : 0, y = zeta / zz;
  // ugięcie: 5/48 M L^2 * krzywizna (interpolacja zeta) + skurcz L^2/8
  const f_mm = b.l_eff_mm ** 2 * (5.2e-7 * m * (y / (As * (d - x)) + ae * (1 - zeta) / Iu) + 3.75e-5 * y);
  // rysa
  const rho = As / (B * Math.min(2.5 * a, hx / 3)), ss = m / (As * zz);
  const sr = bk > a * (6.37 * As / (fl * fl) - 5) ? 6.5e-6 * hx : 1.7e-5 * (b.c_nom_mm + b.fi_strz_mm) + 8.5e-7 * fl / rho;
  const w_k_mm = zeta * a > 0 ? sr * Math.max(ss - 0.15 * ft / rho, 0.6 * ss) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

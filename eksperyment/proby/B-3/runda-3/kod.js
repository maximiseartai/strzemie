export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa, As = b.as_dol_mm2, asw = b.asw_s_mm2_m;
  const fl = b.fi_dol_mm, Mq = b.m_qp_knm;
  const a = h - d, ta = 2 * a, bf = B * fck / 1.4, kd = 0.8 * bf * d;
  const Kh = Math.max(0.69 - fck / 362.3, 0.115) * bf;
  // zginanie: fyd = 434.8, blok 0.8x przy fcd = fck/1.4.
  // Gdy stal się nie uplastycznia, x wynika ze zgodności odkształceń (eps_cu = 3.5 promila).
  const T = As * 434.8, e = 350 * As / kd;
  const C = Math.min(T, kd * (Math.sqrt(e * (e + 2)) - e));
  const m_rd_knm = C * (d - C / bf / 2) / 1e6;
  // ścinanie: kratownica, z = 0.9d, cot(theta) w przedziale <1;2>, równowaga strzemion i krzyżulca betonowego
  const u = Math.min(asw, Kh);
  const v_rd_kn = 3.913e-4 * d * Math.min(2 * asw, Math.sqrt(u * (2 * Kh - u)));
  // skręcanie: rura po osiach prętów podłużnych; ogranicza ją strzemię, stal podłużna albo beton
  const bk = Math.max(B - ta, 1), hk = Math.max(h - ta, 1), Ak = bk * hk;
  const Ts = asw / b.n_ciec_strz, Tl = Math.min(As, b.as_gora_mm2) * 1000 / (bk + hk);
  const t_rd_knm = 8.696e-7 * Ak * Math.min(2 * Ts, Tl, Math.sqrt(Ts * Tl), 0.275 * Kh * h / (B + h));
  // przekrój zarysowany z długotrwałym stosunkiem modułów; zeta = 1 - 0.5 (Mcr/M)^2
  const ft = Math.pow(fck, 2 / 3), ae = 168 / ft, n = ae * As / (B * d);
  const x = (Math.sqrt(n * (2 + n)) - n) * d, zz = d - x / 3, hx = Math.max(h - x, 1), Iu = B * h ** 3 / 12;
  const s2 = (4.243e-7 * ft * Iu / h / Mq) ** 2, zeta = s2 < 0.5 ? 1 - s2 : 0, y = zeta / zz;
  // ugięcie: 5/48 M L^2 razy krzywizna (interpolacja zeta) plus skurcz L^2/8
  const f_mm = b.l_eff_mm ** 2 * (0.52 * Mq * (y / (As * Math.max(d - x, 1)) + ae * (1 - zeta) / Iu) + 3.75e-5 * y);
  // rysa: rozstaw rys i różnica odkształceń stali i betonu
  const rho = As / (B * Math.min(2.5 * a, hx / 3)), ss = Mq / (As * zz);
  const sr = bk > a * (6.37 * As / (fl * fl) - 5) ? 6.5 * hx : 17 * (b.c_nom_mm + b.fi_strz_mm) + 0.85 * fl / rho;
  const w_k_mm = zeta * a > 0 ? sr * Math.max(ss - 1.5e-7 * ft / rho, 0.6 * ss) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

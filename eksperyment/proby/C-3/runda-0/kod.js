export function oblicz(b) {
  const B = b.b_mm, H = b.h_mm, D = b.d_mm, fck = b.f_ck_mpa, A1 = b.as_dol_mm2, A2 = b.as_gora_mm2;
  // zginanie: blok prostokątny, stal ściskana do min(As1, As2), x_eff <= 0.493 d
  const fy = 434.8, fcd = fck / 1.5, bf = B * fcd, F1 = A1 * fy, F2 = Math.min(A1, A2) * fy;
  const x = Math.min((F1 - F2) / bf, 0.493 * D);
  const m_rd_knm = (bf * x * (D - x / 2) + F2 * Math.max(0, D - b.d2_mm)) / 1e6;
  // ścinanie: kratownica, cot(theta) od 1 do 2.5, z = 0.9 d
  const nf = Math.max(0, 0.6 - fck / 417) * fcd, bn = B * nf, aw = b.asw_s_mm2_m * 0.4348;
  const ct = Math.min(2.5, Math.sqrt(Math.max(2, bn / aw) - 1));
  const v_rd_kn = 9e-4 * D * Math.min(aw * ct, bn / 2);
  // skręcanie: rura cienkościenna, t_ef = A/u, theta = 45 stopni
  const s = B + H, tef = B * H / s / 2;
  const t_rd_knm = (B - tef) * (H - tef) * Math.min(2 * aw / b.n_ciec_strz, (A1 + A2) * fy / (s - 2 * tef), nf * tef) / 1e6;
  // przekrój zarysowany, długotrwałe alfa_e = Es(1+phi)/Ecm
  const ae = 450 / Math.pow(fck + 8, 0.844), n = ae * A1 / (B * D);
  const xc = (Math.sqrt(n * (n + 2)) - n) * D, zc = D - xc / 3;
  const i1 = B * H ** 3 / 12, M = b.m_qp_knm * 1e6, ft = 0.6 * Math.pow(fck, 0.667);
  const r = ft * i1 / H / M, z = r < 1 ? 1 - r * r / 2 : 0, ss = M / (A1 * zc);
  // ugięcie: 5/48 L^2 * krzywizna z interpolacją zeta, skurcz eps_cs ok. 0.5 promila
  const f_mm = 5.2e-7 * b.l_eff_mm ** 2 * (z * (ss / (D - xc) + 120 / zc) + (1 - z) * ae * M / i1);
  // rysa: s_r,max * (eps_sm - eps_cm), q = 1 / rho_p,eff
  const q = B * Math.min(2.5 * (H - D), (H - xc) / 3) / A1;
  const w_k_mm = r < 1 ? Math.max(0, (1.7e-5 * (b.c_nom_mm + b.fi_strz_mm) + 8.5e-7 * b.fi_dol_mm * q) * Math.max(ss - 0.22 * ft * q, 0.6 * ss)) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

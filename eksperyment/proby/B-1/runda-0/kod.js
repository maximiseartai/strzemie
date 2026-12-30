export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, fi = b.fi_dol_mm, asw = b.asw_s_mm2_m;
  const M = b.m_qp_knm * 1e6, L = b.l_eff_mm;
  const Bh = B * h, Bhh = Bh * h, dd = d - d2;
  const cs = b.c_nom_mm + b.fi_strz_mm, w2 = 2 * cs + fi;
  // zginanie: fyd = 434.8, fcd = fck/1.5, połowa mniejszego zbrojenia pracuje jak para sił stal-stal
  const mn = Math.min(As, As2), F2 = mn * 217.4;
  const Fc = As * 434.8 - F2;
  const m_rd = Math.max(Fc * (d - 0.75 * Fc / (B * fck)) + F2 * dd, 0) / 1e6;
  // ścinanie: z = 0.9d, cot w zakresie 1..2, nu*fcd ~ 0.62*fck^0.848
  const A = asw * d * 3.913e-4, A2 = 2 * A;
  const C = 5.58e-4 * B * d * fck ** 0.848;
  const v_rd = C < A2 ? C / 2 : Math.min(A2, Math.sqrt(A * (C - A)));
  // skręcanie: tef = max(A/u, 2a), Asl = 2*min(dół, góra), cot w zakresie 1..2
  const P = B + h, t = Math.max(Bh / (2 * P), w2);
  const q1 = asw / b.n_ciec_strz;
  const q2 = 1000 * mn / Math.max(P - 2 * t, 1);
  const t_rd = Math.max((B - t) * (h - t) * 8.696e-7 * Math.min(Math.sqrt(q1 * q2), 2 * q1, q2), 0);
  // przekrój zarysowany długotrwały: E_eff = 1020*fck^0.68
  const pw = fck ** 0.68, a = 196 * As / (pw * B);
  const x = Math.sqrt(a * (a + 2 * d)) - a;
  const dx = d - x, zc = d - x / 3;
  const r = 0.0365 * pw * Bhh / M, cr0 = r < 0.7071;
  const zeta = cr0 ? 1 - r * r : 0;
  // rysa
  const sig = M / (As * zc), ir = B * (h - d) / As;
  const eps = Math.max(sig - 0.3375 * pw * ir, 0.6 * sig);
  const sr = (B / w2 + 1.5) * fi * fi > 3.183 * As ? 6.96e-6 * (h - x) : 1.82e-5 * cs + 2.27e-6 * fi * ir;
  const w_k = cr0 ? Math.max(sr * eps, 0) : 0;
  // ugięcie: interpolacja zeta, pełzanie w E_eff, skurcz eps_cs = 4.5e-4
  const fc = zeta / zc * (5.21e-7 * M / (As * dx) + 5.625e-5);
  const fu = (1 - zeta) * (1.225e-3 * M + 0.0662 * (As - As2) * dd) / (pw * Bhh * h);
  const f_mm = Math.max(L * L * (fc + fu), 0);
  return { m_rd_knm: m_rd, v_rd_kn: v_rd, t_rd_knm: t_rd, w_k_mm: w_k, f_mm: f_mm };
}

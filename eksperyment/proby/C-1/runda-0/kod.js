export function oblicz(b) {
  const fck = b.f_ck_mpa, bw = b.b_mm, h = b.h_mm, d = b.d_mm, fi = b.fi_dol_mm;
  const As1 = b.as_dol_mm2, asw = b.asw_s_mm2_m, fy = 4.348e-4, S = 120;
  // nu*fcd/5e5 (EC2 6.6N, alfa_cc=1, gamma_c=1.5), max chroni przy fck>250
  const nf = Math.max(8e-7 - fck / 3.125e8, 0) * fck;
  // ZGINANIE: blok 0.8x, x <= x_lim = 0.617d (B500, eps_cu=3.5 promila); wynik w kNm
  const lam = 5.333e-7 * bw * fck;
  const x = Math.min(As1 * fy / lam, 0.617 * d);
  const m_rd_knm = lam * x * (d - 0.4 * x);
  // ŚCINANIE: z=0.9d, 1<=cot<=2, kąt optymalny w postaci zamkniętej
  const v2 = asw * d * 7.826e-4, q = v2 / 4;
  const hc = bw * d * nf * 225;
  const v_rd_kn = Math.min(hc, v2, Math.sqrt(v2 * Math.max(hc - q, q)));
  // SKRĘCANIE: rura t_ef = max(A/u, 2c), ograniczona do bh/(b+h); jednostki /5e5
  const c = b.c_nom_mm + b.fi_strz_mm;
  const Ac = bw * h, sbh = bw + h, t0 = Ac / sbh;
  const tef = Math.min(Math.max(t0 / 2, 2 * c + fi), t0);
  const u1 = sbh - tef, Ak = Ac - tef * u1;
  const qw = asw * 8.696e-7 / b.n_ciec_strz;
  const ql = (As1 + b.as_gora_mm2) * fy / (u1 - tef);
  const ct = nf * tef;
  const t_rd_knm = Ak * Math.min(2 * qw, ql, ct / 2, Math.sqrt(qw * Math.min(ql, Math.max(ct - qw, qw))));
  // SGU: Ec,eff = 1746*sqrt(fck) (pełzanie ok. 15/sqrt(fcm)), skurcz 0.5 promila
  const ae = 114.5 / Math.sqrt(fck);
  const ar = ae * As1 / (bw * d);
  const x2 = d * (Math.sqrt(ar * (ar + 2)) - ar);
  const dx = d - x2, zc = d - x2 / 3;
  const M = b.m_qp_knm * 1e6;
  const fctm = 0.3 * Math.pow(Math.min(fck, 55), 0.667);
  const W = Ac * h / 6, hh = h / 2, Mcr = fctm * W;
  const cr = M > Mcr;
  const zeta = cr ? 1 - 0.5 * (Mcr / M) ** 2 : 0;
  const sig = M / (As1 * zc);
  // ir = 0.4/rho_p,eff
  const ir = bw * Math.max(Math.min(h - d, (h - x2) * 0.1333), 1) / As1;
  const w_k_mm = cr ? (1.7e-5 * c + 2.125e-6 * fi * ir) * Math.max(sig - fctm * ir, 0.6 * sig) : 0;
  // krzywizny razy Es: faza I (przekrój sprowadzony) i faza II; skurcz przeliczony na 5/48
  const lev = d - hh, A = As1 * lev;
  const k1 = (M + S * A) / (W * hh / ae + A * lev);
  const k2 = sig / dx + S / zc;
  const f_mm = Math.max(5.2e-7 * b.l_eff_mm ** 2 * (k1 + zeta * (k2 - k1)), 0);
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa, fi = b.fi_dol_mm;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, asw = b.asw_s_mm2_m, m = b.m_qp_knm, L = b.l_eff_mm;
  const c = b.c_nom_mm + b.fi_strz_mm;
  // zginanie: parabola-prostokat (0.81, 0.416), fcd = fck/1.5, fyd = 500/1.15, stal gorna uplastyczniona, x <= 0.7d
  const fB = fck * B;
  const Cs = Math.min(As, As2);
  const Cb = 1.242e-3 * fB;
  const x0 = Math.min((As - Cs) / Cb, 0.7 * d);
  const m_rd_knm = 4.3478e-4 * (Cb * x0 * (d - 0.416 * x0) + Cs * (d - d2));
  // scinanie: z = 0.9d, 1 <= cot <= 2, nu*fcd = 0.6(1-fck/250)*fck/1.4
  const av = asw * 3.913e-4;
  const bv = (250 - fck) * fB * 7.714e-7;
  const v_rd_kn = d * (bv < av ? bv : Math.min(2 * av, Math.sqrt(av * (2 * bv - av))));
  // skrecanie: t = max(A/u, 2*(c+fi_s+fi/2)), Asl = 2*min(As, As2), 1 <= cot <= 2
  const u = 2 * c + fi;
  const Bh = B * h;
  const t = Math.max(0.5 * Bh / (B + h), u);
  const bk = Math.abs(B - t), hk = Math.abs(h - t);
  const p = asw / b.n_ciec_strz;
  const q = 1000 * Cs / (bk + hk);
  const t_rd_knm = 8.6957e-7 * bk * hk * Math.min(2 * p, q, Math.sqrt(p * q));
  // przekroj zarysowany, alfa dlugotrwale = Es(1+phi)/Ecm ~ 790/fcm
  const al = 790 / (fck + 8);
  const ft = Math.pow(fck, 0.6667);
  const y = al / B;
  const yA = y * (As + As2);
  const x = Math.sqrt(yA * yA + 2 * y * (As * d + As2 * d2)) - yA;
  const x3 = x / 3, e = d - x;
  const Ae = As * e, Ag = As2 * (x - d2);
  const J = Ae * (d - x3) + Ag * (x3 - d2);
  const Mn = 1e6 * m;
  const Bhh = Bh * h;
  const rc = 0.0542 * ft * Bhh / Mn;
  const zeta = rc < 1 ? 1 - 0.5 * rc * rc : 0;
  // rysa
  const ss = Mn * e / J;
  const ir = B * Math.min(2.5 * (h - d), (h - x) / 3) / As;
  const eps = Math.max(ss - 0.12 * ft * ir, 0.6 * ss);
  const w_k_mm = zeta && (1.7e-5 * c + 8.5e-7 * fi * ir) * eps;
  // ugiecie: obciazenie + skurcz (eps_cs ~ 0.0004), interpolacja zeta
  const k1 = 11 * Mn * al / (Bhh * h);
  const k2 = (Mn + 96 * (Ae - Ag)) / J;
  const f_mm = L * L * (k1 + zeta * (k2 - k1)) / 1.92e6;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

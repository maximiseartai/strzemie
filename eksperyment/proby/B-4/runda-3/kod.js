export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, M = b.m_qp_knm;
  // zginanie: fcd = fck/1.4, fyd = 500/1.15, blok 0.8x, A8 = 0.8*b*fcd
  const A8 = 0.5714 * B * fck;
  const x = Math.min(434.8 * As / A8, 0.6 * d);
  const m_rd_knm = A8 * x * (d - 0.4 * x) / 1e6;
  // scinanie: kratownica, z = 0.9d, cot w [1,2], nf = nu*fcd
  const nf = 78.86 * fck / (fck + 180), sw = 0.4348 * b.asw_s_mm2_m;
  const z = 0.9 * d, K = nf * B * z, a = sw * z;
  const v_rd_kn = (K <= 2 * a ? K / 2 : Math.min(2 * a, Math.sqrt(a * (K - a)))) / 1000;
  // skrecanie: rura cienkoscienna, sciana nie ciensza niz 2*(c + fi_strz + fi_dol/2)
  const BH = B * h, u = B + h, cs = b.c_nom_mm + b.fi_strz_mm;
  const t = Math.min(Math.max(BH / (2 * u), 2 * cs + b.fi_dol_mm), 0.45 * Math.min(B, h));
  const Ak = (B - t) * (h - t);
  const Ts = 2 * Ak * sw / b.n_ciec_strz;
  const Tl = 869.6 * Ak * Math.min(As, As2) / (u - 2 * t);
  const t_rd_knm = Math.min(Math.sqrt(Ts * Tl), 2 * Ts, Tl, nf * Ak * t) / 1e6;
  // SGU: aL ~ Es/Ec,eff (pelzanie), fct = fctm/6e6
  const p = fck ** 0.65, aL = 183 / p, fct = 5.3e-8 * p;
  const Q = BH + 10 * (As + As2), Mcr = fct * h * Q;
  const n = aL * As / (B * d), xd = d * (Math.sqrt(n * (n + 2)) - n), zz = d - xd / 3;
  const ss = M / (As * zz), rp = As / (2.5 * B * Math.abs(h - d));
  const zeta = M > Mcr ? 1 - (Mcr / M) ** 2 / 2 : 0;
  const w_k_mm = zeta > 0 ? (17 * cs + 0.85 * b.fi_dol_mm / rp) * Math.max(ss - fct * (2.4 / rp + 14.4), 0.6 * ss) : 0;
  const kI = 12 * M * aL / (h * h * Q), kII = ss / (d - xd);
  const f_mm = b.l_eff_mm ** 2 * ((kI + zeta * (kII - kI)) * 0.5208 + zeta * 6.25e-5 / zz);
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

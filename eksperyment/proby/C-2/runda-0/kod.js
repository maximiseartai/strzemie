export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa, As = b.as_dol_mm2;
  // fcd = fck/1.4; sc = nu*fcd, nu = 0.6(1 - fck/250)
  const fcd = fck / 1.4, sc = Math.max(0.6 - fck / 417, 0) * fcd, Bs = B * sc;
  // zginanie: blok prostokątny y = 0.8x, y <= 0.493 d (xi_lim = 0.617), fyd = 434.8
  const y = Math.min(As * 434.8 / (fcd * B), 0.493 * d);
  const m_rd = y * B * fcd * (d - y / 2) / 1e6;
  // ścinanie: kratownica, z = 0.9d, 1 <= cot(theta) <= 2
  const fw = b.asw_s_mm2_m * 0.4348;
  const ct = Math.min(Math.sqrt(Math.max(Bs / fw - 1, 1)), 2);
  const v_rd = Math.min(fw * ct, Bs / 2) * d * 9e-4;
  // skręcanie: rura cienkościenna, tef = max(A/u, 2*odl. osi prętów od krawędzi)
  const c = b.c_nom_mm + b.fi_strz_mm, fi = b.fi_dol_mm;
  const tef = Math.max(B * h / (2 * (B + h)), 2 * c + fi);
  const bk = Math.max(B - tef, 0), hk = Math.max(h - tef, 0);
  const al = (As + b.as_gora_mm2) * 217.4 / (bk + hk), a1 = fw / b.n_ciec_strz;
  const t_rd = bk * hk * Math.min(Math.sqrt(a1 * al), 2 * a1, al, sc * tef / 2) / 5e5;
  // SGU: m = M/Es, ae = Es/Ec,eff (fi = 2.5), fctm = 0.3 fck^(2/3)
  const m = b.m_qp_knm * 5, L = b.l_eff_mm, k = 5.4e-4;
  const ae = 50 / Math.pow(fck, 0.255), fct = 0.3 * Math.pow(fck, 0.667);
  const Ig = B * h * h * h / 12, mcr = fct * Ig / h / 1e5, cr = m > mcr;
  const r = ae * As / (B * d), x = d * (Math.sqrt(r * (r + 2)) - r), zz = d - x / 3;
  const es = m / (As * zz), zt = cr ? 1 - (mcr / m) ** 2 / 2 : 0;
  // krzywizny: k = 1.2*eps_cs (skurcz 1/8 sprowadzony do 5/48), eps_cs = 0.45 promila
  const kI = ae * (m + 2.4e-4 * As * d) / Ig, kII = es / (d - x) + k / zz;
  const f = 0.1042 * L * L * (kI + zt * (kII - kI));
  // rysa: EC2 7.3.4, kt = 0.4, k1 = 0.8, k2 = 0.5
  const q = B * Math.min(2.5 * (h - d), (h - x) / 3) / As;
  const w = cr ? (3.4 * c + 0.17 * fi * q) * Math.max(es - 2e-6 * fct * q, 0.6 * es) : 0;
  return { m_rd_knm: m_rd, v_rd_kn: v_rd, t_rd_knm: t_rd, w_k_mm: Math.max(w, 0), f_mm: f };
}

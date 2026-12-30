export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa, a1 = b.as_dol_mm2, L = b.l_eff_mm;
  const M = b.m_qp_knm * 1e6, fy = 434.8, t3 = 0.3333, fh = fck * B / 3;
  const c = b.c_nom_mm + b.fi_strz_mm, fi = b.fi_dol_mm;

  const F = Math.min(a1 * fy, fh * d);
  const m_rd_knm = F * (d - F / fh / 4) / 1e6;

  const bn = 0.6 * Math.max(1 - fck / 250, 0) * fh, q = b.asw_s_mm2_m * 0.4348;
  const v_rd_kn = 9e-4 * d * Math.min(2.5 * q, bn, Math.sqrt(q * Math.max(2 * bn - q, q)));

  const S = B + h, h0 = B * h / S;
  const t = Math.min(Math.max(h0 / 2, 2 * c + fi), h0);
  const qs = q / b.n_ciec_strz, ql = (a1 + b.as_gora_mm2) * 217.4 / (S - 2 * t);
  const t_rd_knm = 2e-6 * (B - t) * (h - t) * Math.min(Math.sqrt(qs * ql), ql, 2.5 * qs, bn * t / B);

  const ft = fck ** 0.667, ae = 200 / ft, Ig = B * h ** 3 / 12, rr = 0.6 * ft * Ig / (h * M);
  const n1 = ae * a1, r = n1 / (B * d), x = (Math.sqrt(r * (r + 2)) - r) * d;
  const e2 = d - x, zz = d - x * t3, e1 = Math.max(d - h / 2, 0), s = M / (a1 * zz), ne = n1 * e1;
  const z1 = rr < 1 ? 1 - rr * rr / 2 : 0;
  const fI = (ae * M + 120 * ne) / (Ig + ne * e1);
  const f_mm = 5.2e-7 * L * L * (fI + z1 * (s / e2 + 120 / zz - fI));

  const hc = Math.min(2.5 * (h - d), (h - x) * t3), ir = B * hc / a1;
  const w_k_mm = z1 > 0 ? Math.max(8.5e-7 * (20 * c + fi * ir) * Math.max(s - 0.12 * ft * ir, 0.6 * s), 0) : 0;
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

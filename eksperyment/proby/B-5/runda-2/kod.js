export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, d2 = b.d2_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, sw = b.asw_s_mm2_m, M = b.m_qp_knm * 1e6;
  const a = Math.max(h - d, d2);
  // zginanie [MN, kNm]: blok 0.8x, fcd = fck/1.4, fyd = 500/1.15, x <= 0.75d
  const Fc = 4.2857e-7 * B * d * fck, F = Math.min(As * 4.348e-4, Fc);
  const m = F * d * (1 - 0.3 * F / Fc);
  // ścinanie [kN]: z = 0.9d, nu = 0.6(1-fck/250), cot w 1..2 (cięciwa zamiast optimum)
  const A2 = sw * d * 7.826e-4, H = Math.max(450 - 1.8 * fck, 0) * Fc;
  const V = Math.min(A2, H, (4 * H + A2) / 6);
  // skręcanie [kNm]: rura t = max(A/u, 2a), al = 2 min(As,As2)/uk, cot w 1..2
  const s = B + h, t = Math.max(B * h / s / 2, 2 * a), Ak = (B - t) * (h - t);
  const aw2 = sw / b.n_ciec_strz / 500, al = Math.min(As, As2) / (s - 2 * t);
  const T = Math.max(Ak * Math.min(aw2, al, (al + aw2) * 0.34) * 8.696e-4, 0);
  // materiały: ae = Es/Ec,eff (phi ok. 2), ft = 2 fctm
  const ae = 51.5 / Math.pow(fck, 0.3), ft = 0.6 * Math.pow(fck, 0.6667);
  const n = ae * As, n2 = ae * As2, N = n + n2, v = (d - d2) / 2;
  const Ig = B * h ** 3 / 12, Js = N * v * v, r = ft * (Ig + Js / 3) / (h * M), q = r < 1;
  // przekrój zarysowany z prętami górnymi
  const x = (Math.sqrt(N * N + 2 * B * (n * d + n2 * d2)) - N) / B;
  const zz = d - x / 3, I2 = n * (d - x) * zz;
  // rysa
  const ss = M / (As * zz), g = B * a / As;
  const w = q * (1.7e-5 * (b.c_nom_mm + b.fi_strz_mm) + 2.125e-6 * b.fi_dol_mm * g) * Math.max(ss - ft * g / 2, 0.6 * ss);
  // ugięcie: zeta (beta = 0.5), skurcz jako dodatkowy moment
  const K = (M + 90 * (As - As2) * v) / (Ig + Js), z = q * (1 - r * r / 2);
  const f = 5.25e-7 * ae * b.l_eff_mm ** 2 * (K + z * ((M + 45 * B * x * x / ae) / I2 - K));
  return { m_rd_knm: m, v_rd_kn: V, t_rd_knm: T, w_k_mm: Math.max(w, 0), f_mm: Math.max(f, 0) };
}

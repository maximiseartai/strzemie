export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, As2 = b.as_gora_mm2, asw = b.asw_s_mm2_m;
  const mq = b.m_qp_knm, L = b.l_eff_mm, fl = b.fi_dol_mm;
  const cs = b.c_nom_mm + b.fi_strz_mm;
  // zginanie: blok 0.8x, fcd = fck/1.5, fyd = 500/1.15; k = 0.4x na jednostkę siły
  const k = 7.5e5 / (B * fck);
  const Fs = 4.348e-4 * As, F2 = 4.348e-4 * Math.min(As, As2);
  // beton przejmuje Fs - F2, ale x <= 0.6d (wtedy decyduje beton)
  const C = Math.min(Fs - F2, 0.24 * d / k);
  // stal górna: ramię d - d2, ale nie gorsze niż dla samego betonu
  const m_rd_knm = C * (d - C * k) + F2 * (d - Math.min(b.d2_mm, Fs * k, d));
  // ścinanie: z = 0.9d, cot θ w zakresie 1..2, nu = 0.6(1 - fck/250)
  const nf = fck * Math.max(1 - fck / 250, 0);
  const vs = asw * d * 3.913e-4;
  const X = B * d * nf * 3.857e-4;
  const v_rd_kn = Math.min(X / 2, 2 * vs, Math.sqrt(vs * Math.max(X - vs, vs)));
  // skręcanie: rura cienkościenna, t = max(A/u, 2a), pręty podłużne 2·min(As, As2)
  const A = B * h, U = B + h;
  const t = Math.max(A / U / 2, 2 * cs + fl);
  const qs = asw / b.n_ciec_strz * 8.696e-7;
  const ql = F2 / Math.max(U / 2 - t, 0.5);
  const t_rd_knm = Math.max(0, (B - t) * (h - t) *
    Math.min(Math.sqrt(qs * ql), ql, 2 * qs, 4.286e-7 * nf * t));
  // użytkowalność: moduł efektywny (pełzanie) i fct z danych
  const ae = 97.5 / Math.sqrt(fck);
  const fct = 5e-8 * Math.pow(fck, 0.6667);
  const nA = ae * As;
  const Q = h * (A + 10 * (As + As2));
  const r = fct * Q / mq;
  const c = r < 1;
  const n = nA / B;
  const x = Math.sqrt(n * (n + 2 * d)) - n;
  const zz = d - x / 3;
  const S2 = nA * (d - x);
  // b·x³/3 + αAs(d-x)² = αAs(d-x)(d-x/3), bo b·x²/2 = αAs(d-x)
  const I2 = S2 * zz;
  const z = c * (1 - r * r / 2);
  const P = mq * ae * 0.5208;
  const G1 = P * 12 / (Q * h);
  // krzywizna od obciążenia + od skurczu, interpolacja zeta
  const f_mm = L * L * (G1 + z * ((P + 5.625e-5 * S2) / I2 - G1));
  const hc = Math.min(2.5 * (h - d), (h - x) / 3);
  const rho = As / (B * hc);
  const ss = mq / (As * zz);
  const w_k_mm = Math.max(0, c * (18.36 * cs + 0.918 * fl / rho) *
    Math.max(ss - 3.3 * fct / rho, 0.6 * ss));
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

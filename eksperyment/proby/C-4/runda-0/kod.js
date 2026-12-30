export function oblicz(b) {
  const B = b.b_mm, h = b.h_mm, d = b.d_mm, fck = b.f_ck_mpa;
  const As = b.as_dol_mm2, asw = b.asw_s_mm2_m, M = b.m_qp_knm, c25 = 2.5;
  const fcd = fck / 1.5, Bf = B * fcd, hd = h - d;
  const k = Math.max(1 - fck / 250, 0);
  // zginanie: x_eff z równowagi sił, ograniczone do ~x_lim (wtedy decyduje beton)
  const xe = Math.min(As * 434.8 / Bf, 0.47 * d);
  const m_rd_knm = Bf * xe * (d - xe / 2) / 1e6;
  // ścinanie: kratownica, z = 0.9d, cot(theta) w przedziale [1; 2.5]
  const Va = asw * d * 3.913e-4;
  const Vm = Bf * d * k * 5.4e-4;
  const ct = Math.min(Math.sqrt(Math.max(Vm / Va, 2) - 1), c25);
  const v_rd_kn = Math.min(Va * ct, Vm / 2);
  // skręcanie: rura cienkościenna, t_ef = max(A/u, 2a) <= 2A/u
  const t0 = B * h / (B + h);
  const t = Math.min(Math.max(t0 / 2, 2 * hd), t0);
  const bk = B - t, hk = h - t, Ak = bk * hk;
  const Ts = Ak * asw / b.n_ciec_strz * 8.696e-7;
  const Tl = Ak * (As + b.as_gora_mm2) * 4.348e-4 / (bk + hk);
  const cq = Math.min(Math.sqrt(Math.max(Tl / Ts, 1)), c25);
  const t_rd_knm = Math.min(Ts * cq, Tl, k * fcd * Ak * t * 1.2e-6 / (cq + 1 / cq));
  // SGU: alfa_e długotrwałe (pełzanie wliczone w potęgę), przekrój zarysowany
  const fct = fck ** 0.6667;
  const ae = 216 / (fck + 8) ** 0.64;
  const n = ae * As / (B * d);
  const x = d * (Math.sqrt(n * (n + 2)) - n);
  const zz = d - x / 3, S = As * (d - x);
  const I1 = B * h ** 3 / 12;
  const r = 6e-7 * fct * I1 / (h * M);
  let z = 0, w_k_mm = 0;
  if (r < 1) {
    z = 1 - r * r / 2;
    const g = B * Math.min(c25 * hd, (h - x) / 3) / As;
    const sig = M / (As * zz);
    w_k_mm = Math.max((17 * (b.c_nom_mm + b.fi_strz_mm) + 0.85 * b.fi_dol_mm * g) * Math.max(sig - 1.44e-7 * fct * g, 0.6 * sig), 0);
  }
  const f_mm = 0.52 * b.l_eff_mm ** 2 * (z / (S * zz) + (1 - z) * ae / I1) * (M + 9e-5 * S);
  return { m_rd_knm, v_rd_kn, t_rd_knm, w_k_mm, f_mm };
}

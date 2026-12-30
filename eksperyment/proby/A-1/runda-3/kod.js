export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, f = b.x5, As = b.x6, As2 = b.x7;
  const hd = h - d, fy = 4.3478e-4;
  // y1: zginanie, blok paraboliczno-prostokatny, zbrojenie sciskane wg zgodnosci odksztalcen (eps_cu = 3.5 promila)
  const A = 5.7823e-7 * f * B;
  const T = fy * As, Fy = fy * As2, E2 = 7e-4 * As2;
  const p = E2 - T;
  let x = (Math.sqrt(p * p + 4 * A * E2 * a) - p) / (2 * A);
  let F2 = E2 * (1 - a / x);
  if (F2 > Fy) { F2 = Fy; x = (T - Fy) / A; }
  if (F2 < -Fy) { F2 = -Fy; x = (T + Fy) / A; }
  x = Math.max(Math.min(x, 0.61686 * d), 0);
  const y1 = Math.max(0, A * x * (d - 0.41597 * x) + F2 * (d - a));
  // y2: scinanie, strzemiona przy cot(theta) od 1 do 2, krzyzulec betonowy nu = 0.6(1 - fck/250)
  const Ac = 667.05 * A * Math.max(0, 1 - 0.004 * f);
  const k = 3.913e-4 * b.x8;
  const k2 = 2 * k;
  const y2 = d * (Ac < k2 ? Ac / 2 : Math.min(k2, Math.sqrt(k * (Ac - k))));
  // y3: skrecanie, zastepczy przekroj cienkoscienny
  const te = Math.max(B * h / (2 * (B + h)), 2 * Math.max(a, hd));
  const bk = Math.max(B - te, 0), hk = Math.max(h - te, 0);
  const Ak = bk * hk;
  const S = 2 * fy / 1000 * Ak * b.x8 / b.x9;
  const L = 2 * fy * Ak * Math.min(As, As2) / (bk + hk + 1);
  const y3 = Math.max(0, Math.min(2 * S, L, Math.sqrt(Math.abs(S * L))));
  // przekroj zarysowany, Ec,eff = Ecm/3
  const ae = 393.7 / Math.pow(f, 0.239);
  const Bm = 9.6 * B / ae;
  const s = As + As2;
  const xc = (Math.sqrt(s * s + 2 * Bm * (As * d + As2 * a)) - s) / Bm;
  const dx = d - xc;
  const Az = As * (d - xc / 3);
  const m = 12500 * b.x15;
  const fp = Math.pow(f, 0.6667);
  const W = B * h * h;
  const Mcr = 6.625e-4 * fp * W;
  const cr = m > Mcr;
  // y4: szerokosc rys wg EC2 7.3.4, kt = 0.4
  const ss = m / Az;
  const ir = 2.5 * B * hd / As;
  const sr = 1.3736e-3 * (b.x13 + b.x11) + 6.868e-5 * b.x10 * ir;
  const y4 = cr ? Math.max(0, sr * Math.max(ss - 1.5e-3 * fp * (ir + 6), 0.6 * ss)) : 0;
  // y5: ugiecie, zeta = 1 - 0.5(Mcr/M)^2, krzywizna od obciazenia i skurczu
  const r2 = cr ? (Mcr / m) ** 2 : 2;
  const S2 = As * dx - As2 * (xc - a);
  const S1 = (As - As2) * (0.5 * h - a);
  const y5 = Math.max(0, 2.0833e-5 * b.x14 * b.x14 * ((2 - r2) * (m + S2) / (Az * dx) + r2 * ae * (m + S1) / (W * h)));
  return { y1, y2, y3, y4, y5 };
}

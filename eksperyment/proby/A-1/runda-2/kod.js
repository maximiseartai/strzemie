export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, f = b.x5, As = b.x6, As2 = b.x7;
  const hd = h - d;
  // y1: nośność na zginanie, blok paraboliczno-prostokątny, fcd = fck/1.4, fyd = 434.78 MPa,
  //     strefa ściskana ograniczona do xlim = 0.617 d
  const A = 5.7823e-7 * f * B;
  const x = Math.min(4.3478e-4 * As / A, 0.61686 * d);
  const y1 = A * x * (d - 0.41597 * x);
  // y2: ścinanie; strzemiona przy cot(theta) od 1 do 2, krzyżulec betonowy nu = 0.6(1 - fck/250)
  const Ac = 667.05 * A * Math.max(0, 1 - 0.004 * f);
  const k = 3.913e-4 * b.x8;
  const k2 = 2 * k;
  const y2 = d * (Ac < k2 ? Ac / 2 : Math.min(k2, Math.sqrt(k * (Ac - k))));
  // y3: skręcanie, zastępczy przekrój cienkościenny (strzemiona i pręty podłużne)
  const te = Math.max(B * h / (2 * (B + h)), 2 * Math.max(a, hd));
  const bk = B - te, hk = h - te;
  const Ak = bk * hk;
  const S = 8.6957e-7 * Ak * b.x8 / b.x9;
  const L = 8.6957e-4 * Ak * Math.min(As, As2) / (bk + hk);
  const y3 = Math.max(0, Math.min(2 * S, L, Math.sqrt(Math.abs(S * L))));
  // przekrój zarysowany, Ec,eff = Ecm/3 (ae = 28.8 * alfa_e)
  const ae = 393.7 / Math.pow(f, 0.239);
  const Bm = 9.6 * B / ae;
  const s = As + As2;
  const xc = (Math.sqrt(s * s + 2 * Bm * (As * d + As2 * a)) - s) / Bm;
  const dx = d - xc;
  const Az = As * (d - xc / 3);
  const m = 12500 * b.x15;              // M / (eps_cs * Es), eps_cs * Es = 80 MPa
  const fp = Math.pow(f, 0.6667);
  const W = B * h * h;
  const Mcr = 6.625e-4 * fp * W;
  const cr = m > Mcr;
  // y4: szerokość rys wg EC2 7.3.4, kt = 0.4
  const ss = m / Az;
  const ir = 2.5 * B * hd / As;
  const sr = 1.3736e-3 * (b.x13 + b.x11) + 6.868e-5 * b.x10 * ir;
  const y4 = cr ? Math.max(0, sr * Math.max(ss - 1.5e-3 * fp * (ir + 6), 0.6 * ss)) : 0;
  // y5: ugięcie; zeta = 1 - 0.5(Mcr/M)^2, krzywizna od obciążenia i od skurczu
  const r2 = cr ? (Mcr / m) ** 2 : 2;
  const S2 = As * dx - As2 * (xc - a);
  const S1 = (As - As2) * (0.5 * h - a);
  const y5 = Math.max(0, 2.0833e-5 * b.x14 * b.x14 * ((2 - r2) * (m + S2) / (Az * dx) + r2 * ae * (m + S1) / (W * h)));
  return { y1, y2, y3, y4, y5 };
}

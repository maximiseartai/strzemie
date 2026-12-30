export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, f = b.x5, As = b.x6, As2 = b.x7, Mk = b.x15;
  const hd = h - d;
  // y1: MRd, blok paraboliczno-prostokątny (fcd = fck/1.4, fyd = 434.78);
  // wysokość strefy ściskanej ograniczona do granicy uplastycznienia stali (x <= 0.617d)
  const A = 5.7823e-7 * f * B;
  const x = Math.min(4.3478e-4 * As / A, 0.61686 * d);
  const y1 = A * x * (d - 0.41597 * x);
  // y2: VRd, strzemiona przy cot(theta) od 1 do 2 oraz zmiażdżenie krzyżulca betonowego
  const nu = 3.8571e-4 * f * Math.max(0, 1 - 0.004 * f);
  const k = 3.913e-4 * b.x8 * d;
  const Ac = nu * B * d;
  const k2 = 2 * k;
  const y2 = Math.min(k2, Ac < k2 ? Ac / 2 : Math.sqrt(k * (Ac - k)));
  // y3: TRd, zastępczy przekrój cienkościenny (strzemiona, pręty podłużne, beton)
  const te = Math.max(B * h / (2 * (B + h)), 2 * Math.max(a, hd));
  const bk = B - te, hk = h - te;
  const Ak = bk * hk;
  const g = 8.6957e-7 * Ak;
  const S = g * b.x8 / b.x9;
  const L = 1000 * g * Math.min(As, As2) / (bk + hk);
  const y3 = Math.max(0, Math.min(2 * S, L, Math.sqrt(Math.abs(S * L)), 1.1111e-3 * nu * Ak * te));
  // y4: rozwarcie rys; przekrój zarysowany z obu zbrojeniami, Ec,eff = Ecm/3
  const ae = 18.14 / Math.pow(f + 8, 0.3);
  const ft = 1.2e-7 * Math.pow(f, 0.6667);
  const Bm = B / (3 * ae);
  const s = As + As2;
  const xc = (Math.sqrt(s * s + 2 * Bm * (As * d + As2 * a)) - s) / Bm;
  const Az = As * (d - xc / 3);
  const ss = Mk / Az;
  const ir = 2.5 * B * hd / As;
  const W = B * h * h;
  const Mcr = 0.44167 * ft * W;
  const y4 = Mk > Mcr ? Math.max(0, 17.17 * (b.x13 + b.x11 + 0.05 * b.x10 * ir) * Math.max(ss - ft * (ir + ae), 0.6 * ss)) : 0;
  // y5: ugięcie; zeta = 1 - (Mcr/M)^3, ciągła przy przejściu w stan zarysowany
  const zt = Math.max(0, 1 - (Mcr / Mk) ** 3);
  const y5 = Math.max(0, b.x14 * b.x14 * Mk * (0.625 * zt / (Az * (d - xc)) + 0.49 * ae * ae * ae * (1 - zt) / (W * h)));
  return { y1, y2, y3, y4, y5 };
}

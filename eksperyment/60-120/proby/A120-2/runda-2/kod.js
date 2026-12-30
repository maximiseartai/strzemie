export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, A2 = b.x7, M = b.x15, L = b.x14;
  const ft = 3e-7 * f ** 0.6667, Bf = B * f, BH = B * h, a = h - d;
  const Tm = As * 4.3478e-4;
  const y1 = Math.max(Tm * (d - 7e5 * Tm / Bf), 0);
  const r = Bf * Math.max(0.9857 - f / 253.6, 0) / b.x8;
  const y2 = b.x8 * d * 3.913e-4 * Math.min(Math.sqrt(Math.max(r - 1, 1)), 2, r / 2);
  const t = Math.max(BH / (2 * (B + h)), 2 * a);
  const Bt = Math.max(B - t, 1), ht = Math.max(h - t, 1);
  const as = 6.83e-4 * b.x11 * b.x11 / b.x12;
  const al = 8.6956e-4 * Math.min(As, A2) / (Bt + ht);
  const y3 = Math.max(ft * t, Math.min(Math.sqrt(as * al), 2 * as, al)) * Bt * ht;
  const E = 2.179e-3 * f + 0.02923, ae = 1.92 / E;
  const S = As + A2, Sd = As * d + A2 * b.x4, P = ae * S;
  const x = (Math.sqrt(P * P + 2 * B * ae * Sd) - P) / B;
  const dq = d - x / 3, I2 = ae * As * (d - x) * dq;
  const W = BH * h, Mcr = 0.1755 * ft * W, cr = M > Mcr;
  const ri = B * Math.min(7.5 * a, h - x) / As, ss = M / (As * dq);
  const e = Math.max(ss - ft * (ri / 7.5 + 2.4), 0.6 * ss);
  const y4 = cr ? Math.max(e * (17 * (b.x13 + b.x11) + 0.2833 * b.x10 * ri), 0) : 0;
  const k1 = (M + 9.68e-5 * (Sd - S * h / 2)) / (0.0958 * W * h);
  const k2 = (M + 1.1e-4 * (Sd - S * x)) / I2;
  const zt = cr ? 1 - 0.83 * (Mcr / M) ** 2 : 0;
  const y5 = Math.max(L * L * (k1 + zt * (k2 - k1)) / E, 0);
  return { y1, y2, y3, y4, y5 };
}

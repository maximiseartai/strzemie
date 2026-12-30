export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, dp = b.x4, f = b.x5, As = b.x6, Ap = b.x7;
  const M = b.x15 * 1e6;
  const ft = 0.3 * Math.pow(f, 0.6667);
  const E = 3675 * Math.pow(f + 8, 0.3);
  const A = B * h, c0 = h - d;
  const T = As * 434.78;
  const y1 = Math.max(T * (d - 0.7708 * T / (B * f)), 0) / 1e6;
  const V = b.x8 * d * 3.913e-4;
  const X = 3.857e-4 * B * d * (1 - f / 250) * f;
  const c2 = X / V - 1;
  const y2 = Math.max(c2 >= 1 ? V * Math.min(Math.sqrt(c2), 2) : X / 2, 0);
  const te = Math.max(0.5 * A / (B + h), 2 * Math.max(dp, c0));
  const bk = Math.max(B - te, 0), hk = Math.max(h - te, 0);
  const q = 0.7854 * b.x11 * b.x11 / b.x12;
  const Lr = Math.min(As, Ap) / Math.max(bk + hk, 1);
  const ct = Math.min(Math.max(Math.sqrt(Lr / q), 1), 2);
  const y3 = bk * hk * Math.max(869.56 * Math.min(q * ct, Lr / ct), te * ft) / 1e6;
  const n = 2e5 / E;
  const r = n * As / (B * d);
  const x2 = d * (Math.sqrt(r * (r + 2)) - r);
  const dx = d - x2;
  let I = A * h * h / 12, S = 0, y4 = 0;
  if (M > ft * A * h * 0.1767) {
    I = B * x2 ** 3 / 3 + n * As * dx * dx;
    S = As * dx - Ap * (x2 - dp);
    const ss = M / (As * (d - x2 / 3));
    const pe = As / (B * Math.min(2.5 * c0, (h - x2) / 3));
    y4 = (1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 / pe) * Math.max(ss - ft * (0.4 / pe + 0.1333 * n), 0.6 * ss);
  }
  const L = b.x14;
  const y5 = Math.max(L * L * (0.1042 * M / E + 6.25e-5 * n * S) / I, 0);
  return { y1, y2, y3, y4, y5 };
}

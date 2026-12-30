export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, L = b.x14, fy = 434.78;
  const M = b.x15 * 1e6, a = 0.5714 * B * f;
  const x = Math.min(As * fy / a, d);
  const y1 = Math.max(a * x * (d - 0.4 * x) / 1e6, 0);
  const nf = Math.max(f * (0.4286 - f / 583), 0);
  const q = 341.5 * b.x11 * b.x11 / b.x12;
  const r = B * nf / (b.x9 * q), V = b.x9 * q * 9e-4 * d;
  const c = Math.min(Math.sqrt(Math.max(r - 1, 1)), 2);
  const y2 = c * V * Math.min(1, r / (1 + c * c));
  const t = Math.max(B * h / (B + h) / 2, 2 * (b.x13 + b.x11) + b.x10);
  const bk = Math.max(B - t, 0), hk = Math.max(h - t, 0), Ak = bk * hk;
  const ft = 0.3 * Math.pow(f, 0.6667);
  const y3 = Ak * Math.max(t * ft, Math.min(2 * q, b.x10 * b.x10 * 1366 / (bk + hk + 1), t * nf)) / 1e6;
  const aL = 45 / Math.pow(f + 8, 0.3), W = B * h * h;
  const Mcr = ft * W / 5.6, I1 = W * h / 10.5, cr = M > Mcr;
  const n = aL * As / (B * d), k = Math.sqrt(n * (n + 2)) - n, xc = k * d;
  const ss = M / (As * Math.max(d - xc / 3, 1));
  const g = B * Math.abs(h - d) / As;
  const e1 = Math.max(ss - ft * g, 0.6 * ss);
  const y4 = cr ? e1 * (1.7e-5 * (b.x13 + b.x11) + 2.125e-6 * b.x10 * g) : 0;
  const m = Mcr / M, zt = cr ? 1 - 0.5 * m * m : 0;
  const dx = d - xc;
  const I2 = B * xc * xc * xc / 3 + aL * As * dx * dx;
  const y5 = 0.52 * b.x15 * L * L * aL * (zt / I2 + (1 - zt) / I1);
  return { y1, y2, y3, y4, y5 };
}

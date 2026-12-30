export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, fy = 434.78;
  const nf = f * Math.max(0.4286 - f / 583.3, 0), ft = 0.3 * f ** 0.6667;
  const a = 0.5714 * B * f, T = As * fy;
  const y1 = T * Math.max(d - T / (2.5 * a), 0) / 1e6;
  const A = b.x8 * 0.43478, V = B * nf;
  const c = Math.min(Math.sqrt(Math.max(V / A, 2) - 1), 2);
  const y2 = Math.min(A * c, V * c / (1 + c * c)) * d * 9e-4;
  const t = Math.max(B * h / (2 * (B + h)), 2 * b.x4), Ak = (B - t) * (h - t);
  const as = 0.7854 * b.x11 * b.x11 / b.x12;
  const al = Math.min(As, b.x7) / Math.max(B + h - 2 * t, 1);
  const c3 = Math.min(Math.max(Math.sqrt(al / as), 1), 2);
  const y3 = Math.max(ft * t, 869.56 * Math.min(as * c3, al / c3)) * Math.max(Ak, 0) / 1e6;
  const M = b.x15 * 1e6, n = 15 * As, r = n / (B * d);
  const xc = d * (Math.sqrt(r * r + 2 * r) - r);
  const ss = M / (As * (d - xc / 3));
  const rp = As / (B * Math.min(2.5 * (h - d), (h - xc) / 3));
  const e = Math.max(ss - ft * (0.4 / rp + 2.4), 0.6 * ss);
  const cr = M > 0.18 * ft * B * h * h;
  const y4 = cr ? e * (3.4 * (b.x13 + b.x11) + 0.17 * b.x10 / rp) * 5.05e-6 : 0;
  const I = cr ? B * xc ** 3 / 3 + n * (d - xc) ** 2 : B * h ** 3 / 12;
  const y5 = 8.125e-6 * M * b.x14 * b.x14 / I;
  return { y1, y2, y3, y4, y5 };
}

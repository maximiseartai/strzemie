export function oblicz(b) {
  const B = b.x1, h = b.x2, f = b.x5, As = b.x6, w = b.x8, M = b.x15, fy = 434.78;
  const d = Math.min(b.x3, h);
  const bh = B * h, Bd = B * d, hd = h - d, s2 = B + h;
  // y1: nośność na zginanie MRd [kNm]
  const fc = 0.5786 * B * f;
  const F = As * fy;
  const y1 = Math.min(F * (d - 0.416 * Math.min(F / fc, d)), 0.46 * fc * d * d) / 1e6;
  // y2: nośność strzemion na ścinanie [kN], cot=2, ograniczona przez VRd,max
  const ws = w * d * 3.913e-4;
  const vm = Bd * f * Math.max(1 - f / 250, 0) * 3.857e-4;
  const y2 = Math.min(2 * ws, Math.sqrt(Math.max(ws * (vm - ws), ws * ws)), vm / 2);
  // y3: nośność na skręcanie [kNm]
  const t = Math.min(2 * Math.max(b.x4, hd, bh / (4 * s2)), bh / s2);
  const bk = B - t, hk = h - t;
  const a = w / (1e3 * b.x9);
  const l = Math.min(As, b.x7) / (bk + hk);
  const y3 = 8.696e-4 * bk * hk * Math.min(2 * a, Math.sqrt(a * l), l);
  // y4: szerokość rys [mm]
  const aL = 54.42 / (f + 8) ** 0.3;
  const ft = f ** (2 / 3);
  const n = aL * As / Bd;
  const x = d * (Math.sqrt(n * (n + 2)) - n);
  const hx = h - x;
  const sE = 5 * M / (As * (d - x / 3));
  const r = As / (B * Math.min(2.5 * hd, hx / 3));
  const eps = Math.max(sE - 6e-7 * ft / r, 0.6 * sE);
  const cc = b.x13 + b.x11, p = b.x10;
  const g = 2 * cc + p;
  const sr = B > g * (3.183 * As / (p * p) - 1.5) ? 1.3 * hx : 3.4 * cc + 0.17 * p / r;
  const bhh = bh * h;
  const Mc = 0.053 * ft * bhh;
  const cr = M > Mc;
  const y4 = cr ? sr * eps : 0;
  // y5: ugięcie [mm]
  const kc = 0.135 * sE / (d - x);
  const z = cr ? 1 - (Mc / M) ** 2 / 2 : 0;
  const u = 5 * M * aL / (bhh * h);
  const y5 = b.x14 * b.x14 * Math.max(z * kc, u);
  return { y1, y2, y3, y4, y5 };
}

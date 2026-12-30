export function oblicz(b) {
  const bw = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fc = b.x5, As = b.x6, As2 = b.x7;
  const s = b.x12, L = b.x14, M = b.x15 * 1e6;
  // y1: zginanie, fcd = fck/1.4, blok 0.8x, stal gorna ze zgodnosci odksztalcen (moze byc rozciagana)
  const T = As * 434.78, a = bw * fc / 1.75, k = 700 * As2, p = k - T, a2 = 2 * a;
  let x = (Math.sqrt(p * p + 2 * a2 * k * d2) - p) / a2;
  const Cs = As2 * Math.min(700 - 700 * d2 / x, 434.78);
  const Cc = T - Cs;
  x = Cc / a;
  const y1 = Math.max(Cc * (d - 0.4 * x) + Cs * (d - d2), 0) / 1e6;
  // y2: scinanie, strzemiona + krzyzulec betonowy, cot w [1, 2]
  const w = 0.7854 * b.x11 * b.x11 / s, bd = bw * d;
  const Vs = b.x9 * w * d * 0.3913;
  const Vh = bd * fc * Math.max(250 - fc, 1) * 7.714e-7;
  const y2 = Math.min(2 * Vs, Vh, Math.sqrt(Vs * (2 * Vh - Math.min(Vs, Vh))));
  // y3: skrecanie, tef = 2*a2, strzemie 1 cieta, podluzne 2*min(As, As2), cot w [1, 2]
  const t2 = 2 * d2, bk = Math.max(bw - t2, 1), hk = Math.max(h - t2, 1);
  const R = Math.min(As, As2) / (w * (bk + hk));
  const y3 = bk * hk * w * Math.min(2, Math.sqrt(R), R) * 8.6956e-4;
  // y4, y5: stan uzytkowalnosci, modul dlugotrwaly (phi ok. 1.3)
  const aL = 32.84 / Math.pow(fc, 0.25);
  const f = 0.3 * Math.pow(fc, 0.6667), t = bw * h * h;
  const Mcr = 0.175 * f * t;
  const r = aL * As / bd;
  const xL = d * (Math.sqrt(r * (r + 2)) - r);
  const dx = d - xL, zc = d - xL / 3, ss = M / (As * zc);
  const g = bw * Math.max(h - d, 1) / As;
  const cr = M > Mcr;
  const y4 = cr ? (1.7e-5 * (b.x13 + b.x11) + 2.125e-6 * b.x10 * g) * Math.max(ss - f * (g + 2.4), 0.6 * ss) : 0;
  const q = Mcr / M;
  const z = cr ? 1 - q * q / 2 : 0;
  const y5 = 5.365e-7 * L * L * (z * (ss / dx + 60 / zc) + aL * (1 - z) * M / (t * h * 0.0958));
  return { y1: y1, y2: y2, y3: y3, y4: y4, y5: y5 };
}

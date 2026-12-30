export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, A2 = b.x7, M = b.x15;
  // y1: nosnosc na zginanie (blok 0.8x, fcd=fck/1.4, fyd=500/1.15, Es*eps=700)
  const Bf = B * fck;
  const u = 760.87 * As / Bf, v = 1225 * A2 / Bf;
  const P = (v - u) / 2;
  const xq = Math.sqrt(P * P + v * d2) - P;
  const w = v * Math.max(0, Math.min(0.6169, 1 - d2 / xq));
  const x = Math.min(u - w, 0.6169 * d);
  const y1 = Math.max(0, 5.7143e-7 * Bf * (x * (d - 0.4 * x) + w * (d - d2)));
  // y2: scinanie, cot 1..2, krzyzulec betonowy
  const nu = Math.max(0, 0.6 - fck / 416.67);
  const k = b.x8 * d * 3.913e-4, m = Bf * d * nu * 6.4286e-4;
  const kk = Math.min(k, m / 2);
  const y2 = Math.min(2 * kk, Math.sqrt(kk * (m - kk)));
  // y3: skrecanie (rura cienkoscienna, cot 2)
  const Bh = B * h, cc = b.x13 + b.x11;
  const tef = Math.max(Bh / (B + h) / 2, 2 * cc + b.x10);
  const bk = B - tef, hk = h - tef;
  const y3 = Math.max(0, 8.4348e-4 * bk * hk * Math.min(0.002 * b.x8 / b.x9,
    Math.min(As, A2) / Math.max(bk + hk, 1e-9), nu * fck * tef * 6.5714e-4));
  // y4, y5: rysa i ugiecie od momentu x15
  const E = 6.534e-3 * Math.pow(fck + 8, 0.3);
  const f4 = 1.4e-7 * Math.pow(fck, 0.6667), bh2 = Bh * h;
  const r = f4 * bh2 / 3.9598 / M;
  const ar = 0.11852 * As / (E * B * d);
  const xc = d * (Math.sqrt(ar * (ar + 2)) - ar);
  const S = M / (As * (d - xc / 3));
  const kU = M / (E * bh2 * h);
  let wk = 0, curv = kU;
  if (r < 0.70711) {
    const g = B * Math.min(2.5 * (h - d), (h - xc) / 3) / As;
    wk = (17 * cc + 0.85 * b.x10 * g) * Math.max(S - f4 * g, 0.6 * S);
    const kI = S / (1.4222 * (d - xc));
    curv = kI + (kU - kI) * r * r;
  }
  const y5 = b.x14 * b.x14 * curv;
  return { y1: y1, y2: y2, y3: y3, y4: Math.max(0, wk), y5: y5 };
}

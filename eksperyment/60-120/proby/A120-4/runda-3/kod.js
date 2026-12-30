export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, A2 = b.x7, M = b.x15;
  const Bf = B * fck, xl = 0.6169, c7 = 5.7143e-7;
  // y1: nośność na zginanie (blok 0.8x, fcd=fck/1.4, fyd=500/1.15, Es*eps=700, zbrojenie ściskane)
  const u = 760.87 * As / Bf, v = 1225 * A2 / Bf, P = (v - u) / 2;
  const xq = Math.sqrt(P * P + v * d2) - P;
  const w = Math.max(0, Math.min(xl * v, u - xq));
  const x = Math.min(u - w, xl * d);
  const y1 = Math.max(0, c7 * Bf * (x * (d - 0.4 * x) + w * (d - d2)));
  // y2: ścinanie, cot od 1 do 2, z = 0.9d, krzyżulec betonowy
  const nu = 0.6 - fck / 416.67;
  const k = 7.826e-4 * b.x8, m = 6.4286e-4 * Bf * nu;
  const kk = Math.min(k, m) / 2;
  const y2 = d * Math.min(k, Math.sqrt(kk * (m - kk)));
  // y3: skręcanie, rura cienkościenna, cot = 2, tef = 2*(otulina + strzemię) + pręt
  const cc = b.x13 + b.x11, tef = 2 * cc + b.x10;
  const bk = B - tef, hk = h - tef;
  const y3 = Math.max(0, bk * hk * Math.min(1.7391e-6 * b.x8 / b.x9,
    8.6957e-4 * Math.min(As, A2) / (bk + hk), c7 * nu * fck * tef));
  // y4, y5: rysa i ugięcie od momentu x15
  const t = Math.pow(fck, 0.6667), E = 6.534e-3 * Math.pow(fck + 8, 0.3), n = 0.11852 / E;
  const Bh = B * h, c0 = 3.5355e-8 * t * h / M, rg = c0 * Bh;
  const rc = rg + c0 * 2 * (n - 1) * (As + A2);
  const ar = n * As / (B * d);
  const xc = d * (Math.sqrt(ar * (ar + 2)) - ar);
  const S = M / (As * (d - xc / 3));
  const kU = M / (E * Bh * h * h);
  let wk = 0, curv = 2 * kU;
  if (rc < 0.70711) {
    const g = B * Math.min(2.5 * (h - d), (h - xc) / 3) / As;
    wk = (17 * cc + 0.85 * b.x10 * g) * Math.max(S - 1.4e-7 * t * g, 0.6 * S);
    const kI = S / (1.4222 * (d - xc));
    curv = kI + (kU - kI) * rg * rg;
  }
  return { y1: y1, y2: y2, y3: y3, y4: Math.max(0, wk), y5: b.x14 * b.x14 * Math.max(0, curv) };
}

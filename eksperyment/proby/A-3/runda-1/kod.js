export function oblicz(b) {
  const B = b.x1, h = b.x2, d2 = b.x4, f = b.x5, As = b.x6, A2 = b.x7, w = b.x8, p = b.x10, M = b.x15;
  const d = Math.min(b.x3, h);
  const bh = B * h, Bd = B * d, hd = h - d;
  // y1: MRd [kNm]; siły w MN, długości w mm; stal x7 na głębokości x4, sprężysta lub uplastyczniona
  const C = 5.786e-7 * B * f;
  const Fs = As * 4.3478e-4;
  const A2E = A2 * 7e-4;
  const k = (A2E - Fs) / 2;
  const Xe = Math.sqrt(k * k + C * A2E * d2) - k;
  const Xp = Math.max(Xe, (As - A2) * 4.3478e-4);
  const xm = Math.min(Xp / C, 0.617 * d);
  const y1 = Math.max(C * xm * (d - 0.416 * xm) + (Fs - Xp) * (d - d2), 0);
  // y2: VRd,s z ograniczeniem VRd,max (zmienny kąt krzyżulców)
  const ws = w * d * 3.913e-4;
  const vm = Bd * f * (250 - f) * 1.5428e-6;
  const m = Math.min(ws, vm / 2);
  const y2 = Math.min(2 * ws, Math.sqrt(m * (vm - m)));
  // y3: nośność na skręcanie
  const q = bh / (B + h);
  const t = Math.min(2 * Math.max(d2, hd, q / 4), q);
  const bk = B - t, hk = h - t;
  const a = w / (1e3 * b.x9);
  const l = Math.min(As, A2) / (bk + hk);
  const y3 = 8.696e-4 * bk * hk * Math.min(2 * a, Math.sqrt(a * l), l);
  // y4: szerokość rys [mm]
  const aL = 54.42 / (f + 8) ** 0.3;
  const ft = f ** 0.6667;
  const n = aL * As / Bd;
  const x = d * (Math.sqrt(n * (n + 2)) - n);
  const hx = h - x;
  const M5 = 5 * M;
  const sE = M5 / (As * (d - x / 3));
  const r3 = B * Math.min(7.5 * hd, hx) / As;
  const eps = Math.max(sE - 2e-7 * ft * (r3 + aL), 0.6 * sE);
  const sr = Math.min(1.3 * hx, 3.4 * (b.x13 + b.x11) + 0.05667 * p * r3);
  const bhh = bh * h;
  const R = 5.3e-8 * ft * bhh / M;
  const cr = R < 1;
  const y4 = cr ? sr * eps : 0;
  // y5: ugięcie [mm]
  const u = M5 * aL / (bhh * h);
  const zk = cr ? (2 - R * R) * 0.069 * sE / (d - x) : 0;
  const y5 = b.x14 ** 2 * Math.max(zk, u);
  return { y1, y2, y3, y4, y5 };
}

export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, As2 = b.x7, M = b.x15;
  const f = 4.3478e-4, c7 = 7e-4;
  const BD = B * d;
  // y1: nośność na zginanie (parabola-prostokąt, fcd = fck/1.4, zgodność odkształceń z As2)
  const a = 5.782e-7 * B * fck;
  const Fs = As * f;
  const p = c7 * As2 - Fs;
  const v = 2 * c7 * a * d2;
  const u = Math.sqrt(p * p + 2 * v * As2) - p;
  const C2 = As2 * Math.min(f, c7 - v / u);
  const x = Math.min((Fs - C2) / a, 0.617 * d);
  const y1 = a * x * (d - 0.416 * x) + C2 * (d - d2);
  // y2: ścinanie, zmienny kąt krzyżulca, cot w zakresie 1..2
  const A = b.x8 * d * 3.913e-4;
  const V = BD * fck * (3.857e-4 - 1.543e-6 * fck);
  const m = Math.min(A, V / 2);
  const y2 = Math.min(2 * A, Math.sqrt(m * (V - m)));
  // y3: skręcanie (strzemiona oraz pręty podłużne 2*min(As,As2)), cot w zakresie 1..2
  const hd = h - d;
  const t = Math.max(B * h / (B + h) / 2, 2 * hd);
  const bk = B - t, hk = h - t;
  const K = bk * hk * 8.6956e-4;
  const Ts = K * b.x8 / b.x9 / 1000;
  const Tl = K * Math.min(As, As2) / (bk + hk);
  const y3 = Math.max(0, Math.min(Tl, 2 * Ts, Math.sqrt(Tl * Ts)));
  // SGU: przekrój zarysowany, długotrwały (phi ok. 2)
  const P = Math.pow(fck + 8, 0.3);
  const r = 54.42 * As / (BD * P);
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const s = M / (As * (d - xc / 3));
  const g = Math.pow(fck, 0.6667);
  const W = B * h * h;
  const q = g * W / (M * 1.82e7);
  const rp = As / (B * Math.min(2.5 * hd, (h - xc) / 3));
  const e = Math.max(s - 1.32e-7 * g / rp, 0.6 * s);
  const cr = q < 1;
  const L2 = b.x14 * b.x14;
  const y4 = cr ? (17 * (b.x13 + b.x11) + 0.85 * b.x10 / rp) * e : 0;
  const y5 = cr ? 0.345 * L2 * s / (d - xc) * (2 - q * q) : 272 * L2 * M / (P * W * h);
  return { y1, y2, y3, y4, y5 };
}

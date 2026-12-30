export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, As2 = b.x7, M = b.x15;
  const f = 4.3478e-4, BD = B * d;
  // y1: zginanie, blok paraboliczno-prostokątny, zgodność odkształceń As2
  const a = 5.782e-7 * B * fck;
  const Fs = As * f;
  const p = 7e-4 * As2 - Fs;
  const S = Math.sqrt(p * p + 2.8e-3 * a * d2 * As2);
  const C2 = Math.min(f * As2, Fs + (p - S) / 2);
  const x = Math.min((Fs - C2) / a, 0.617 * d);
  const y1 = Math.max(0, a * x * (d - 0.416 * x) + C2 * (d - d2));
  // y2: ścinanie, zmienny kąt krzyżulca (cot 1..2)
  const A = b.x8 * d * 7.826e-4;
  const V = BD * fck * (3.857e-4 - 1.543e-6 * fck);
  const m = Math.min(A, V) / 2;
  const y2 = Math.min(A, Math.sqrt(m * (V - m)));
  // y3: skręcanie, przekrój cienkościenny zastępczy
  const Bh = B * h, hd = h - d;
  const t = Math.max(Bh / (B + h) / 2, 2 * hd);
  const bk = Math.max(B - t, 0), hk = Math.max(h - t, 0);
  const tl = Math.min(As, As2) / (bk + hk);
  const ts = b.x8 / b.x9 / 1000;
  const y3 = bk * hk * 8.6956e-4 * Math.min(tl, 2 * ts, Math.sqrt(tl * ts));
  // SGU: przekrój zarysowany, obciążenie długotrwałe
  const r = 40.93 * As / (BD * Math.pow(fck, 0.2387));
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const s = M / (As * (d - xc / 3));
  const g = Math.pow(fck, 0.6667);
  const gW = g * Bh * h;
  const q = gW / (M * 1.82e7);
  let y4 = 0;
  let y5 = Math.max(0, 1045 * (M / h + 3.98e-5 * (As - As2)) / gW);
  if (q < 1) {
    const rq = As / (B * Math.min(7.5 * hd, h - xc));
    const e = Math.max(s - 4.4e-8 * g / rq, 0.6 * s);
    y4 = Math.max(0, (17 * (b.x13 + b.x11) + 0.28333 * b.x10 / rq) * e);
    y5 = 0.3657 * s / (d - xc) * (2 - q * q) / (1 + 0.15 * As2 / As);
  }
  return { y1, y2, y3, y4, y5: y5 * b.x14 ** 2 };
}

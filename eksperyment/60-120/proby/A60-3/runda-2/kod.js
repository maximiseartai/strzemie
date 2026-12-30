export function oblicz(b) {
  const B = b.x1, H = b.x2, D = b.x3, D2 = b.x4, F = b.x5, As = b.x6, A2 = b.x7;
  const fy = 434.78;
  const M = b.x15 * 1e6;
  const bh = B * H;
  const bd = B * D;
  const hd = H - D;
  const ft = 0.3 * Math.pow(F, 0.6667);
  const Mc = ft * bh * H;
  // y1: nośność na zginanie (parabola-prostokąt, zbrojenie ściskane sprężyste)
  const C = 0.5782 * B * F;
  const q = 700 * A2 - As * fy;
  const x = (Math.sqrt(q * q + 2800 * C * A2 * D2) - q) / (2 * C);
  const s2 = Math.min(fy, 700 * (1 - D2 / x));
  const y1 = Math.max(C * x * (D - 0.416 * x) + A2 * s2 * (D - D2), 0) / 1e6;
  // y2: ścinanie, zmienny kąt krzyżulca, cot w zakresie od 1 do 2
  const A = b.x8 * D * 3.913e-4;
  const V = bd * F * Math.max(250 - F, 0) * 1.5429e-6;
  const m = Math.min(A, V / 2);
  const y2 = Math.min(2 * A, Math.sqrt(m * (V - m)));
  // y3: skręcanie (strzemiona, zbrojenie podłużne, moment rysujący)
  const t = Math.max(bh / (2 * (B + H)), 2 * Math.max(hd, D2));
  const p = Math.max(B - t, 0);
  const r = Math.max(H - t, 0);
  const a = b.x8 / b.x9;
  const l = 1000 * Math.min(As, A2) / (p + r);
  const y3 = p * r * Math.max(0.86956 * Math.min(l, 2 * a, Math.sqrt(a * l)), t * ft) / 1e6;
  // y4: szerokość rys
  const n = 6 * As / bd;
  const xc = (Math.sqrt(n * n + 2 * n) - n) * D;
  const ss = M / (As * (D - xc / 3));
  const re = As / (B * Math.min(2.5 * hd, (H - xc) / 3));
  const sr = 3.4 * (b.x13 + b.x11) + 0.17 * b.x10 / re;
  const de = Math.max(ss - ft * (0.4 / re + 2.4), 0.6 * ss);
  const cr = M > 0.18 * Mc;
  const y4 = cr ? Math.abs(sr * de) * 5.2e-6 : 0;
  // y5: ugięcie długotrwałe
  const y5 = b.x14 * b.x14 * (cr ? 8.33e-7 * ss / (D - xc) : 3.07e-4 * M / (Mc * H));
  return { y1, y2, y3, y4, y5 };
}

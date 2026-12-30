export function oblicz(b) {
  const B = b.x1, H = b.x2, D = b.x3, F = b.x5, As = b.x6, A2 = b.x7, f = b.x10;
  const M = b.x15 * 1e6;
  const bh = B * H;
  const bd = B * D;
  const hd = H - D;
  // fk = 0.18*fctm, Mcr = moment rysujący przyjęty w danych
  const fk = 0.054 * Math.pow(F, 0.6667);
  const Mcr = fk * bh * H;
  // y1: zginanie, blok naprężeń, bez zbrojenia ściskanego
  const BF = B * F;
  const y1 = Math.max(As * (D - 312.8 * As / BF), 0) * 4.391e-4;
  // y2: ścinanie, zmienny kąt krzyżulca (cot od 1 do 2)
  const A = b.x8 * D * 3.913e-4;
  const V = bd * F * (250 - F) * 1.5429e-6;
  const m = Math.min(A, V / 2);
  const y2 = Math.min(2 * A, Math.sqrt(m * (V - m)));
  // y3: skręcanie
  const t = Math.max(bh / (2 * (B + H)), 2 * Math.max(hd, b.x4));
  const p = Math.max(B - t, 0);
  const r = Math.max(H - t, 0);
  const a = b.x8 / b.x9;
  const l = 1000 * Math.min(As, A2) / (p + r);
  const y3 = p * r * Math.max(Math.min(l, 2 * a, Math.sqrt(a * l)), 6.389 * t * fk) * 8.6956e-7;
  // przekrój zarysowany z długotrwałym alfa_e ~ 1/fctm
  const n = 8.64 / fk * As / bd;
  const x = (Math.sqrt(n * (n + 2)) - n) * D;
  const z = D - x / 3;
  const hx = H - x;
  const ss = M / (As * z);
  // y4: szerokość rys (gałąź 1.3(h-x) przy dużym rozstawie prętów)
  const ire = B * Math.min(7.5 * hd, hx) / As;
  const cc = b.x13 + b.x11;
  const g = cc + f / 2;
  const w = 0.7854 * f * f;
  const sr = (B - 2 * g) * w > 5 * g * (As - w) ? 6.5e-6 * hx : 1.7e-5 * cc + 2.833e-7 * f * ire;
  const de = Math.max(ss - fk * (0.7407 * ire + 10), 0.6 * ss);
  const cr = M > Mcr;
  const y4 = cr ? Math.max(sr * de, 0) : 0;
  // y5: ugięcie długotrwałe (pełzanie + skurcz, interpolacja zarysowania)
  const rr = Mcr / M;
  const kI = 5.512e-5 * (M / H + 32 * (As - A2)) / Mcr;
  const kII = (ss / (D - x) + 135 / z) / ((1 + rr * rr) * (1.808e6 + 4.519e7 * A2 / bd));
  const y5 = b.x14 * b.x14 * Math.max(cr ? kII : kI, 0);
  return { y1, y2, y3, y4, y5 };
}

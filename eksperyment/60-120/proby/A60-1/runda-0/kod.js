export function oblicz(b) {
  const B = b.x1, H = b.x2, d = b.x3, a2 = b.x4, f = b.x5, As = b.x6, As2 = b.x7;
  const fyd = 434.78, fcd = f / 1.4;
  // y1: nośność na zginanie, przekrój prostokątny, zbrojenie podwójne
  const a = 0.8 * B * fcd, T = As * fyd, q = 700 * As2;
  let x = (T - As2 * fyd) / a;
  let Cs = As2 * fyd;
  if (x * 265.22 < 700 * a2) {
    const p = q - T;
    x = (Math.sqrt(p * p + 4 * a * q * a2) - p) / (2 * a);
    Cs = q * (x - a2) / x;
  }
  const y1 = Math.max(a * x * (d - 0.4 * x) + Cs * (d - a2), 0) / 1e6;
  // y2: nośność na ścinanie, strzemiona i ściskane krzyżulce betonowe, 1 <= cot(theta) <= 2
  const A = b.x8 * d * 3.913e-4;
  const Bm = Math.max(0.42857 - 0.0017143 * f, 0) * f * B * d * 0.0009;
  const y2 = Math.min(2 * A, Bm < 2 * A ? Bm / 2 : Math.sqrt(A * (Bm - A)));
  // y3: nośność na skręcanie, przekrój cienkościenny zastępczy (przybliżenie)
  const s1 = B + H, t = B * H / (2 * s1);
  const sw = b.x8 / 1000 / b.x9;
  const sl = (As + As2) / (2 * (s1 - 2 * t));
  const y3 = 7.391e-4 * (B - t) * (H - t) * Math.sqrt(sw * Math.min(sl, 4 * sw));
  // y4: szerokość rys pod momentem x15
  const M = b.x15 * 1e6, fct6 = 0.05 * Math.pow(f, 0.667);
  const Mc = fct6 * B * H * H;
  const re = As / (2.5 * B * (H - d));
  const ss = M / (0.87 * As * d);
  const r = Mc / M;
  const y4 = r < 0.87 ? (1.79e-5 * b.x13 + 8.95e-7 * b.x10 / re) * Math.max(ss - 2.4 * fct6 / re, 0.6 * ss) : 0;
  // y5: ugięcie, interpolacja między stanem I i II
  const zt = Math.max(1 - 0.5 * r * r, 0);
  const EIg = (10577 + 86.5 * f) * B * H * H * H;
  const y5 = M * b.x14 * b.x14 * (zt / (1.0577e6 * As * d * d) + (1 - zt) / EIg);
  return { y1, y2, y3, y4, y5 };
}

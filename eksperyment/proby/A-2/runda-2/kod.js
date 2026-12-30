export function oblicz(b) {
  const B = b.x1, H = b.x2, D = b.x3, a = b.x4, fck = b.x5, As = b.x6, As2 = b.x7;
  const Sw = b.x8 / 1000, c = b.x13 + b.x11, L = b.x14, M = b.x15 * 1e6;
  const fy = 500 / 1.15, fcd = fck / 1.5, Es = 2e5, e3 = 0.3;
  // y1: nośność na zginanie, przekrój podwójnie zbrojony
  const Fs = As * fy, ac = 0.81 * B * fcd, k2 = 700 * As2, p = k2 - Fs;
  let x = (Math.sqrt(p * p + 4 * ac * k2 * a) - p) / (2 * ac);
  let s2 = 700 * (x - a) / x;
  if (s2 > fy) { s2 = fy; x = Math.max((Fs - As2 * fy) / ac, 0); }
  const y1 = Math.max((ac * x * (D - 0.416 * x) + As2 * s2 * (D - a)) / 1e6, 0);
  // y2: ścinanie, strzemiona, cot(theta) w przedziale 1..2, krzyżulec betonowy
  const z = 0.9 * D, nu = 0.6 * Math.max(1 - fck / 250, 0.1), fc2 = fck / 1.4;
  const A = Sw * z * fy, nC = nu * B * z * fc2;
  const ct = Math.min(2, Math.sqrt(Math.max(nC / A - 1, 1)));
  const y2 = Math.min(A * ct, nC * ct / (1 + ct * ct)) / 1000;
  // y3: skręcanie
  const bk = Math.max(B - 2 * a, 1), hk = Math.max(H - 2 * a, 1), Ak = bk * hk;
  const S = Sw / b.x9, Ls = (As + As2) / (2 * (bk + hk));
  const Ts = 2 * Ak * fy * Math.min(2 * S, 0.85 * Math.sqrt(S * Ls));
  const y3 = Math.min(Ts, nu * fc2 * Ak * 40) / 1e6;
  // przekrój zarysowany (SGU)
  const Ec = 22 * 1000 * Math.pow((fck + 8) / 10, e3), ae = Es / Ec;
  const ar = ae * As / (B * D), xc = (Math.sqrt(ar * ar + 2 * ar) - ar) * D;
  const ss = M / (As * (D - xc / 3));
  const fct = e3 * Math.pow(fck, 2 / 3), W = B * H * H / 6, Mcr = fct * W;
  // y4: szerokość rys
  const hc = Math.min(2.5 * (H - D), (H - xc) / 3, H / 2), re = As / (B * hc);
  const eps = Math.max(ss - 0.4 * fct / re * (1 + ae * re), 0.6 * ss) / Es;
  const y4 = M > 1.05 * Mcr ? (3.4 * c + 0.17 * b.x10 / re) * eps : 0;
  // y5: ugięcie
  const Icr = B * xc * xc * xc / 3 + ae * As * (D - xc) * (D - xc), Ig = W * H / 2;
  const r = Mcr / M, ze = M > Mcr ? 1 - 0.5 * r * r : 0;
  const y5 = M * L * L / (6 * Ec) * (ze / Icr + (1 - ze) / Ig);
  return { y1: y1, y2: y2, y3: y3, y4: y4, y5: y5 };
}

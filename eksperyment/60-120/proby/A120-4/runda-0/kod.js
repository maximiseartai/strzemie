export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, d2 = b.x4, fck = b.x5, As = b.x6, A2 = b.x7;
  const c = b.x13, fy = 500 / 1.15, fcd = fck / 1.4, a = 0.8 * B * fcd;
  // y1: zginanie, blok prostokatny, stal sciskana sprezysto-plastyczna
  const T = As * fy, C = A2 * 700, p = C - T;
  let x = T / a, F2 = 0;
  if (x > d2) {
    const xq = (Math.sqrt(p * p + 4 * a * C * d2) - p) / (2 * a);
    F2 = A2 * Math.max(0, Math.min(fy, 700 * (xq - d2) / xq));
    x = (T - F2) / a;
  }
  if (x > 700 * d / (700 + fy)) {
    const q = F2 + As * 700;
    x = (Math.sqrt(q * q + 4 * a * As * 700 * d) - q) / (2 * a);
  }
  const y1 = Math.max(0, a * x * (d - 0.4 * x) + F2 * (d - d2)) / 1e6;
  // y2: scinanie, cot 2, ograniczenie krzyzulcem betonowym (zmienny kat 1..2)
  const z = 0.9 * d, nu = Math.max(0, 0.6 * (1 - fck / 250));
  const k = b.x8 / 1000 * z * fy, m = B * z * nu * fcd;
  const V = 2 * k <= m / 2.5 ? 2 * k : (k >= m / 2 ? m / 2 : Math.sqrt(k * (m - k)));
  const y2 = V / 1000;
  // y3: skrecanie (rura cienkoscienna, cot 2)
  const tef = Math.max(B * h / (2 * (B + h)), 2 * (c + b.x11 + b.x10 / 2));
  const bk = Math.max(B - tef, 0), hk = Math.max(h - tef, 0), Ak = bk * hk;
  const uk = Math.max(2 * (bk + hk), 1);
  const Ts = 4 * Ak * (b.x8 / 1000 / b.x9) * fy;
  const Tl = Ak * (As + A2) * fy / uk;
  const Tm = nu * fcd * Ak * tef * 0.8;
  const y3 = 0.97 * Math.min(Ts, Tl, Tm) / 1e6;
  // y4, y5: rysa i ugiecie od momentu x15 w przekroju zarysowanym
  const Ec = 22000 * Math.pow((fck + 8) / 10, 0.3), n = 200000 / Ec;
  const fct = 0.3 * Math.pow(fck, 2 / 3), Mcr = fct * B * h * h / 6, Ms = b.x15 * 1e6;
  const ar = n * As / (B * d), xc = (Math.sqrt(ar * ar + 2 * ar) - ar) * d;
  const II = B * xc * xc * xc / 3 + n * As * (d - xc) * (d - xc);
  const Ig = B * h * h * h / 12;
  let wk = 0, zeta = 0;
  if (Ms > Mcr) {
    const ss = Ms / (As * (d - xc / 3));
    const hc = Math.min(2.5 * (h - d), (h - xc) / 3, h / 2);
    const rp = As / (B * hc);
    const e = Math.max(ss - 0.4 * fct / rp * (1 + n * rp), 0.6 * ss) / 200000;
    wk = (3.4 * (c + b.x11) + 0.17 * b.x10 / rp) * e;
    zeta = 1 - 0.5 * (Mcr / Ms) * (Mcr / Ms);
  }
  const curv = Ms / Ec * (zeta / II + (1 - zeta) / Ig);
  const y5 = 0.140625 * b.x14 * b.x14 * curv;
  return { y1: y1, y2: y2, y3: y3, y4: Math.max(0, wk), y5: Math.max(0, y5) };
}

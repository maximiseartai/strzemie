export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, fc = b.x5, As = b.x6, M = b.x15;
  // y1: zginanie EC2, blok 0.8x, fcd = fc/1.4, fyd = 434.78, zgodnosc odksztalcen dla x7 (odl. a = x4)
  const k = 1.1428e-6 * fc * B;
  const A7 = 7e-4 * b.x7;
  const bq = A7 - 4.3478e-4 * As;
  const x = Math.min((Math.sqrt(bq * bq + 2 * k * A7 * a) - bq) / k, 0.6168 * d);
  const y1 = Math.max(k * x * (0.5 * d - 0.2 * x) + A7 * (1 - a / x) * (d - a), 0);
  // y2: scinanie, strzemiona, cot(theta) <= 2, krzyzulec betonowy
  const Sv = 3.913e-4 * b.x8;
  const r = B * fc * (3.8571e-4 - 1.5429e-6 * fc) / Sv;
  const y2 = Sv * d * (r < 2 ? r / 2 : Math.min(2, Math.sqrt(r - 1)));
  // y3: skrecanie, strzemiona razem z podluznym, 1 <= cot <= 2
  const tef = Math.max(B * h / (2 * (B + h)), 2 * a);
  const a1 = Math.max(B - tef, 0), a2 = Math.max(h - tef, 0);
  const Ls = b.x8 / b.x9;
  const Ll = 1000 * Math.min(As, b.x7) / (a1 + a2);
  const y3 = 8.6956e-7 * a1 * a2 * Math.min(Ll, Math.sqrt(Ll * Ls), 2 * Ls);
  // przekroj zarysowany (SLS)
  const ae = 13.69 / Math.pow(fc, 0.2393);
  const nr = ae * As / (B * d);
  const xc = (Math.sqrt(nr * (nr + 2)) - nr) * d;
  const Az = As * (d - xc / 3);
  const ft = Math.pow(fc, 0.6667);
  const W = B * h * h;
  const Mcr = 5e-8 * ft * W;
  const cr = M > Mcr;
  // y4: szerokosc rys (EC2 7.3.4)
  const ss = M / Az;
  const re = As / (B * Math.min(2.5 * a, (h - xc) / 3));
  const eps = Math.max(ss - 1.4e-7 * ft / re, 0.6 * ss);
  const sr = 17 * (b.x13 + b.x11) + 0.85 * b.x10 / re;
  const y4 = cr ? eps * sr : 0;
  // y5: ugiecie, interpolacja zeta
  const zt = cr ? 1 - (Mcr / M) ** 2 / 2 : 0;
  const y5 = 0.70312 * M * b.x14 ** 2 *
    (zt / (Az * (d - xc)) + ae * (13.333 + 355.56 / fc) * (1 - zt) / (W * h));
  return { y1, y2, y3, y4, y5 };
}

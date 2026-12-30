export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, fc = b.x5, As = b.x6, M = b.x15 * 1e6;
  // y1: nośność na zginanie (EC2, prostokątny blok 0.8x, fcd = fc/1.4, fyd = 434.78)
  const k = 5.714e-7 * fc * B;
  const x = Math.min(As * 4.3478e-4 / k, 0.6168 * d);
  const y1 = k * x * (d - 0.4 * x);
  // y2: ścinanie, strzemiona, cot(theta) <= 2, krzyżulec betonowy (wariant EC2)
  const Sv = b.x8 * 391.3;
  const r = B * Math.max(fc * (385.71 - 1.5429 * fc), 0) / Sv;
  const y2 = Sv * d / 1e6 * (r < 2 ? r / 2 : Math.min(2, Math.sqrt(r - 1)));
  // y3: skręcanie, strzemiona razem z podłużnym 2*min(As, As'), 1 <= cot <= 2
  const c0 = h - d;
  const tef = Math.max(B * h / (2 * (B + h)), 2 * Math.max(b.x4, c0));
  const a1 = Math.max(B - tef, 0), a2 = Math.max(h - tef, 0);
  const Ls = b.x8 / b.x9, Ll = 1000 * Math.min(As, b.x7) / (a1 + a2);
  const ct = Math.min(Math.max(Math.sqrt(Ll / Ls), 1), 2);
  const y3 = 8.6956e-7 * a1 * a2 * Math.min(Ls * ct, Ll / ct);
  // przekrój zarysowany (SLS)
  const ae = 18.14 * Math.pow(fc + 8, -0.3);
  const nr = ae * As / (B * d);
  const xc = (Math.sqrt(nr * (nr + 2)) - nr) * d;
  const zz = d - xc / 3;
  const ft = Math.pow(fc, 0.6667);
  const Mcr = 0.05 * ft * B * h * h;
  // y4: szerokość rys (EC2 7.3.4)
  const ss = M / (As * zz);
  const re = As / (B * Math.min(2.5 * c0, (h - xc) / 3));
  const eps = Math.max(ss - 0.14 * ft / re, 0.6 * ss);
  const sr = 1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 / re;
  const cr = M > Mcr;
  const y4 = cr ? Math.max(eps * sr, 0) : 0;
  // y5: ugięcie (interpolacja zeta, pełzanie przybliżone)
  const zt = cr ? 1 - (Mcr / M) ** 2 / 2 : 0;
  const Icr = ae * As * (d - xc) * zz;
  const y5 = 5.2083e-7 * M * b.x14 ** 2 * ae *
    (1.35 * zt / Icr + (18 + 480 / fc) * (1 - zt) / (B * h ** 3));
  return { y1, y2, y3, y4, y5 };
}

export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, fck = b.x5, As = b.x6, As2 = b.x7;
  const asw = b.x8, phi = b.x10, M = b.x15, L = b.x14;
  // y1: nosnosc na zginanie (prostokatny blok naprezen, fcd = fck/1.4, fyd = 500/1.15)
  const bf = B * fck;
  const t = Math.min(304.35 * As / bf, d / 3);
  const y1 = t * bf * (d - t) * 1.4286e-6;
  // y2: scinanie VRd = min(VRd,s ; VRd,max), cot(theta) w przedziale 1..2
  const fq = fck * Math.max(1 - 0.004 * fck, 0);
  const Sv = asw * d * 3.913e-4;
  const r = asw * 1.0145 / (B * fq);
  const w = Math.min(r, 0.5);
  const y2 = Sv * Math.min(2, Math.sqrt(w * (1 - w)) / r);
  // y3: skrecanie, min(strzemiona, podluzne), cot(theta) w przedziale 1..2
  const e = h - d;
  const A = B * h;
  const P = B + h;
  const tef = Math.max(A / (P + P), e + e, 2 * b.x4);
  const G = (B - tef) * (h - tef) * 8.6957e-7;
  const S = G * asw / b.x9;
  const Lt = G * 1000 * Math.min(As, As2) / (P - 2 * tef);
  const y3 = Math.max(0, Math.min(2 * S, Lt, Math.sqrt(Math.abs(S * Lt))));
  // przekroj zarysowany (alfa_e dlugotrwale), moment rysujacy
  const ae = 280.6 / Math.pow(fck, 0.77);
  const ne = ae * As / B;
  const x = Math.sqrt(ne * (ne + 2 * d)) - ne;
  const hx = h - x;
  const ss = M / (As * (d - x / 3));
  const fp = Math.pow(fck, 2 / 3);
  const Ah = A * h;
  const Mcr = fp * Ah * 5.349e-8;
  const cr = M > Mcr;
  // y4: szerokosc rys wk (EC2 7.3.4, rozstaw maks. 1.3(h-x) przy rzadkich pretach)
  const hc3 = Math.max(Math.min(7.5 * e, hx), 1);
  const rho3 = As / (B * hc3);
  const cs = b.x13 + b.x11;
  const sr = B / (2 * cs + phi) + 1.5 > 3.183 * As / (phi * phi)
    ? 6.65 * hx : 17 * cs + 0.2833 * phi / rho3;
  const eps = Math.max(ss - fp * (4e-8 / rho3 + 7.2e-7), 0.6 * ss);
  const y4 = cr ? Math.abs(sr * eps) : 0;
  // y5: ugiecie (interpolacja zeta, pelzanie, skurcz w krzywiznie II)
  const kI = ae * M * 5.521 / (Ah * h);
  const zt = cr ? 1 - 0.82 * (Mcr / M) ** 2 : 0;
  const kII = 0.6771 * ss / (d - x);
  const y5 = L * L * (kI + zt * (kII - kI));
  return { y1, y2, y3, y4, y5 };
}

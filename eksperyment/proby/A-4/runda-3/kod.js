export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, fck = b.x5, As = b.x6, As2 = b.x7;
  const asw = b.x8, phi = b.x10, L = b.x14, M = b.x15;
  // y1: nosnosc na zginanie (prostokatny blok naprezen, fyd = 500/1.15)
  const bf = B * fck;
  const t = 304.35 * As / bf;
  const y1 = t * bf * Math.abs(d - t) * 1.4286e-6;
  // y2: scinanie VRd = min(VRd,s ; VRd,max), cot(theta) w przedziale 1..2
  const fq = fck * Math.max(0.98571 - 0.0039429 * fck, 0);
  const r = asw / (B * fq);
  const w = Math.min(r, 0.5);
  const y2 = asw * d * 3.913e-4 * Math.min(2, Math.sqrt(w * (1 - w)) / r);
  // y3: skrecanie, min(strzemiona, podluzne), cot(theta) w przedziale 1..2
  const e = h - d, e2 = e + e, A = B * h, P = B + h;
  const tef = Math.max(A / (P + P), e2, 2 * b.x4);
  const bt = B - tef, ht = h - tef;
  const S = asw / b.x9;
  const Lt = 1000 * Math.min(As, As2) / (bt + ht);
  const y3 = Math.max(0, bt * ht * 8.6957e-7 * Math.min(2 * S, Lt, Math.sqrt(Math.abs(S * Lt))));
  // przekroj zarysowany z ALL zbrojeniem sciskanym (alfa_e dlugotrwale)
  const ae = 280.6 / Math.pow(fck, 0.77);
  const p = ae / B, n1 = p * As, n2 = p * As2, s = n1 + n2;
  const x = Math.sqrt(s * s + 2 * (n1 * d + n2 * b.x4)) - s;
  const u = d - x, hx = h - x, Az = As * (d - x / 3);
  const fp = Math.pow(fck, 0.6667);
  const Ah = A * h, mr = fp * Ah * 5.349e-8 / M, cr = mr < 1;
  const ss = M / Az;
  // y4: szerokosc rys wk (EC2 7.3.4)
  const g = B * Math.min(7.5 * e, hx) / As;
  const sr = B / e2 + 1.5 > 3.183 * As / (phi * phi)
    ? 6.65 * hx : 17 * (b.x13 + b.x11) + 0.2833 * phi * g;
  const eps = Math.max(ss - fp * (4e-8 * g + 7.2e-7), 0.6 * ss);
  const y4 = cr ? Math.abs(sr * eps) : 0;
  // y5: ugiecie, interpolacja zeta; krzywizna II z pelzaniem i skurczem (S = b x^2 / 2ae)
  const kI = ae * M * 5.682 / (Ah * h);
  const kII = (0.5208 * M + 2.5e-5 * x * x / p) / (Az * u);
  const zt = cr ? 1 - 0.7 * mr * mr : 0;
  const y5 = L * L * Math.abs(kI + zt * (kII - kI));
  return { y1, y2, y3, y4, y5 };
}

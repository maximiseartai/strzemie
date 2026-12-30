export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, f = b.x5, As = b.x6, Mk = b.x15;
  // y1: nośność na zginanie (blok paraboliczno-prostokątny, fcd = fck/1.4, fyd = 500/1.15)
  const T = As * 434.78;
  const y1 = Math.max(0, T * (d - 0.71944 * T / (B * f))) / 1e6;
  // y2: ścinanie, strzemiona z cot(theta) w zakresie 1..2 oraz zmiażdżenie krzyżulca
  const nf = 4.2857e-4 * (1 - f / 250) * f;
  const z = 0.9 * d;
  const k = b.x8 * z * 4.3478e-4;
  const A = nf * B * z;
  const k2 = 2 * k;
  const y2 = Math.max(0, Math.min(k2, A < k2 ? A / 2 : Math.sqrt(k * (A - k))));
  // y3: skręcanie, model cienkościennego przekroju zastępczego
  const te = Math.max(B * h / (2 * (B + h)), 2 * Math.max(b.x4, h - d));
  const bk = B - te, hk = h - te;
  const Ak = bk * hk;
  const g = Ak * 8.6957e-7;
  const S = g * b.x8 / b.x9;
  const L = g * Math.min(As, b.x7) / (bk + hk) * 1000;
  const y3 = Math.max(0, Math.min(2 * S, L, Math.sqrt(Math.abs(S * L)), nf * Ak * te / 1000));
  // y4: rozwarcie rys (przekrój zarysowany z alfa = 3*Es/Ecm)
  const ae = 18.14 / Math.pow(f + 8, 0.3);
  const m = 3 * ae * As;
  const n = m / (B * d);
  const x = (Math.sqrt(n * (n + 2)) - n) * d;
  const ss = Mk * 1e6 / (As * (d - x / 3));
  const ft = 0.12 * Math.pow(f, 0.6667);
  const ir = 2.5 * B * (h - d) / As;
  const eps = Math.max(ss - ft * (ir + ae), 0.6 * ss);
  const W0 = B * h * h;
  const Mcr = ft * W0 * 4.4167e-7;
  const cr = Mk > Mcr;
  const y4 = cr ? Math.max(0, (1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 * ir) * eps) : 0;
  // y5: ugięcie (interpolacja zeta, Ec,eff = Ecm/3, kalibracja z danych)
  const zt = cr ? 1 - 0.5 * (Mcr / Mk) ** 2 : 0;
  const Icr = B * x ** 3 / 3 + m * (d - x) ** 2;
  const y5 = b.x14 ** 2 * Mk * ae * (1.875 * zt / Icr + 13.5 * (1 - zt) / (W0 * h));
  return { y1, y2, y3, y4, y5 };
}

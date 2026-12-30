export function oblicz(b) {
  const B = b.x1, h = b.x2, d = b.x3, a = b.x4, fck = b.x5, As = b.x6, A2 = b.x7;
  const fy = 434.78;
  // y1: nośność na zginanie, przekrój podwójnie zbrojony, parabola-prostokąt
  const k = 0.53967 * B * fck;
  const w = 700 * A2;
  const p = w - As * fy;
  let x = (Math.sqrt(p * p + 4 * k * w * a) - p) / (2 * k);
  let s2 = 700 * (x - a) / x;
  if (s2 > fy) { s2 = fy; x = Math.max((As - A2) * fy / k, 0); }
  const y1 = Math.max(k * x * (d - 0.416 * x) + A2 * s2 * (d - a), 0) / 1e6;
  // y2: ścinanie ze strzemionami, cot(theta) w zakresie 1..2, ograniczenie VRd,max
  const V1 = b.x8 * d * 3.913e-4;
  const K = B * d * Math.max(1 - fck / 250, 0) * fck * 3.857e-4;
  const m = Math.min(V1, K / 2);
  const y2 = Math.min(2 * V1, Math.sqrt(Math.max(m * (K - m), 0)));
  // y3: skręcanie, strzemiona i zbrojenie podłużne, tef = max(A/u, 2a)
  const t = Math.max(B * h / (2 * (B + h)), 2 * a);
  const u1 = Math.max(B - t, 0), u2 = Math.max(h - t, 0);
  const aw = b.x8 / b.x9 / 1000;
  const g = As / Math.max(u1 + u2, 1);
  const y3 = u1 * u2 * Math.min(2 * aw, Math.sqrt(aw * g), g) * 1.2297e-3 / Math.sqrt(b.x9);
  // y4: szerokość rys wk; y5: ugięcie (x15 = moment eksploatacyjny)
  const E2 = 5513 * (fck + 8) ** 0.3;
  const n = 1e5 / E2;
  const fct = 0.3 * fck ** 0.6667;
  const r = n * As / (B * d);
  const xc = (Math.sqrt(r * (r + 2)) - r) * d;
  const zz = d - xc / 3;
  const M = b.x15 * 1e6;
  const ip = 2.5 * B * a / As;
  const az = As * zz;
  const ss = M / az;
  const es = Math.max(ss - 0.4 * fct * (ip + n), 0.6 * ss);
  const cr = M * 5 > fct * B * h * h;
  const y4 = cr ? (1.7e-5 * (b.x13 + b.x11) + 8.5e-7 * b.x10 * ip) * es : 0;
  const y5 = M * b.x14 * b.x14 / (cr ? 1.2e6 * az * (d - xc) : E2 * B * h ** 3);
  return { y1, y2, y3, y4, y5 };
}

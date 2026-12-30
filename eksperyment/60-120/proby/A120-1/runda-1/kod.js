export function oblicz(b) {
  const bw = b.x1, h = b.x2, d = b.x3, As = b.x6, As2 = b.x7, fc = b.x13, L = b.x14;
  const fyd = 500 / 1.15;
  const fcd = 0.85 * fc / 1.5;
  const d2 = Math.max(h - d, 1);
  // y1: zginanie, blok prostokątny 0.8x, stal ściskana ze zgodności odkształceń
  const T = As * fyd;
  const a = 0.8 * fcd * bw;
  const k = 700 * As2;
  const p = k - T;
  let x = (-p + Math.sqrt(p * p + 4 * a * k * d2)) / (2 * a);
  let fs2 = 700 * (x - d2) / x;
  if (fs2 > fyd) {
    fs2 = fyd;
    x = Math.max((T - As2 * fyd) / a, 1e-3);
  }
  const Cc = a * x;
  const y1 = Math.max(Cc * (d - 0.4 * x) + As2 * fs2 * (d - d2), 0) / 1e6;
  // y2: ścinanie strzemionami, zmienny kąt theta, cot theta w [1, 2]
  const Asw = b.x9 * 3.14159 * b.x11 * b.x11 / 4;
  const z = 0.9 * d;
  const Vs1 = Asw * fyd * z / b.x12;
  const nu = 0.6 * Math.max(1 - fc / 250, 0.1);
  const Vmax0 = bw * z * nu * fcd;
  let c = Math.sqrt(Math.max(Vmax0 / Vs1 - 1, 0));
  c = Math.min(Math.max(c, 1), 2);
  const y2 = Math.min(Vs1 * c, Vmax0 / (c + 1 / c)) / 1e3;
  // y3: moment rysujący, przekrój niezarysowany
  const fctm = 0.3 * Math.pow(fc, 2 / 3);
  const y3 = 1.15 * fctm * bw * h * h / 6 / 1e6;
  // y4: szerokość rys, stała z lekkim zapasem
  const y4 = 0.28;
  // y5: ugięcie, skalowanie ~ L^2/d
  const y5 = 2e-4 * L * L / d;
  return { y1: y1, y2: y2, y3: y3, y4: y4, y5: y5 };
}

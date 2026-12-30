export function oblicz(b) {
  const bw = b.x1, h = b.x2, d = b.x3, As = b.x6, fc = b.x13, L = b.x14;
  const fyd = 500 / 1.15;
  const fcd = 0.85 * fc / 1.5;
  // y1: nośność na zginanie (EC2, prostokątny blok naprężeń, bez limitu x/d)
  const T = As * fyd;
  const x = T / (0.8 * fcd * bw);
  const y1 = Math.max(T * (d - 0.4 * x), 0) / 1e6;
  // y2: nośność na ścinanie strzemionami, kąt theta zmienny, cot theta w [1, 2]
  const Asw = b.x9 * 3.14159 * b.x11 * b.x11 / 4;
  const z = 0.9 * d;
  const Vs1 = Asw * fyd * z / b.x12;
  const nu = 0.6 * Math.max(1 - fc / 250, 0.1);
  const Vmax0 = bw * z * nu * fcd;
  let c = Math.sqrt(Math.max(Vmax0 / Vs1 - 1, 0));
  c = Math.min(Math.max(c, 1), 2);
  const y2 = Math.min(Vs1 * c, Vmax0 / (c + 1 / c)) / 1e3;
  // y3: moment rysujący, przybliżenie
  const fctm = 0.3 * Math.pow(fc, 2 / 3);
  const y3 = 1.15 * fctm * bw * h * h / 6 / 1e6;
  // y4: szerokość rys, przybliżenie stałą
  const y4 = 0.28;
  // y5: ugięcie, przybliżenie ~ L^2/d
  const y5 = 2e-4 * L * L / d;
  return { y1: y1, y2: y2, y3: y3, y4: y4, y5: y5 };
}

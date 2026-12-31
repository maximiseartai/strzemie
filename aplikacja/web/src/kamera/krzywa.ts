const wspolrzedna = (a: number, b: number, s: number): number => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;

export function krzywa(css: string): (t: number) => number {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (css.match(/-?[\d.]+/g) ?? []).map(Number);

  return (t) => {
    let [a, b] = [0, 1];

    for (let i = 0; i < 24; i++) {
      const s = (a + b) / 2;

      if (wspolrzedna(x1, x2, s) < t) a = s;
      else b = s;
    }

    return wspolrzedna(y1, y2, (a + b) / 2);
  };
}

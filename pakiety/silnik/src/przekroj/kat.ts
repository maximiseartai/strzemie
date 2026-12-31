export function sinCos(stopnie: number): [number, number] {
  switch (((stopnie % 360) + 360) % 360) {
    case 0: return [0, 1];
    case 90: return [1, 0];
    case 180: return [0, -1];
    case 270: return [-1, 0];
    default: return [Math.sin((stopnie * Math.PI) / 180), Math.cos((stopnie * Math.PI) / 180)];
  }
}

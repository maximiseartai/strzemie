/** Statystyki stosunku wartości zmierzonej do obliczonej. Powyżej 1 obliczenie jest ostrożne, poniżej obiecuje za dużo. */
export interface Statystyka {
  liczba: number;
  srednia: number;
  /** Współczynnik zmienności: odchylenie standardowe przez średnią. */
  zmiennosc: number;
  p5: number;
  p95: number;
}

export const zaokr = (v: number, miejsca = 3): number => Number(v.toFixed(miejsca));

export function statystyka(stosunki: readonly number[]): Statystyka {
  const n = stosunki.length;
  const srednia = stosunki.reduce((s, v) => s + v, 0) / n;
  const wariancja = stosunki.reduce((s, v) => s + (v - srednia) ** 2, 0) / (n - 1);
  const rosnaco = [...stosunki].sort((a, b) => a - b);
  const percentyl = (p: number): number => {
    const miejsce = p * (n - 1);
    const i = Math.floor(miejsce);
    return rosnaco[i]! + (miejsce - i) * ((rosnaco[i + 1] ?? rosnaco[i]!) - rosnaco[i]!);
  };
  return { liczba: n, srednia: zaokr(srednia), zmiennosc: zaokr(Math.sqrt(wariancja) / srednia), p5: zaokr(percentyl(0.05)), p95: zaokr(percentyl(0.95)) };
}

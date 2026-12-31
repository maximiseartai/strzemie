const rysunki = new WeakMap<HTMLCanvasElement, () => void>();

export const zapamietajRysunek = (plotno: HTMLCanvasElement, rysuj: () => void): void => { rysunki.set(plotno, rysuj); };

export const narysujOdNowa = (plotno: HTMLCanvasElement): boolean => {
  const rysuj = rysunki.get(plotno);
  rysuj?.();

  return rysuj !== undefined;
};

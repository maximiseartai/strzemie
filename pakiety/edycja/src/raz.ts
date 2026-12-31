const NAJWYZEJ_WYNIKOW = 8;

export function razNa<K extends WeakKey, R extends readonly (WeakKey | string)[], W>(policz: (wlasciciel: K, ...reszta: R) => W): (wlasciciel: K, ...reszta: R) => W {
  const pamiec = new WeakMap<K, readonly { reszta: R; wynik: W }[]>();

  return (wlasciciel, ...reszta) => {
    const zapisane = pamiec.get(wlasciciel) ?? [];
    const jest = zapisane.find((z) => z.reszta.every((klucz, i) => klucz === reszta[i]));

    if (jest) return jest.wynik;
    const wynik = policz(wlasciciel, ...reszta);
    pamiec.set(wlasciciel, [{ reszta, wynik }, ...zapisane.slice(0, NAJWYZEJ_WYNIKOW - 1)]);

    return wynik;
  };
}

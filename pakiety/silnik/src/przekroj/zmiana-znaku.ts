export interface ZmianaZnaku {
  wartosc: number;
  wiekszeSpelnia: boolean;
}

const MNOZNIK_KROKU = 1.05;

const NAJDALEJ_KROKOW = 95;

const POLOWIENIA = 60;

export function najblizszaZmianaZnaku(zapasPrzy: (v: number) => number | null, teraz: number): ZmianaZnaku | null {
  const przedzial = (od: number, dokad: number): { mniejsza: number; wieksza: number } | null => {
    const [mniejsza, wieksza] = [Math.min(od, dokad), Math.max(od, dokad)];
    const [a, b] = [zapasPrzy(mniejsza), zapasPrzy(wieksza)];

    return a !== null && b !== null && a * b <= 0 ? { mniejsza, wieksza } : null;
  };

  for (let i = 0; i < NAJDALEJ_KROKOW; i++) {
    const znaleziony = przedzial(teraz * MNOZNIK_KROKU ** i, teraz * MNOZNIK_KROKU ** (i + 1)) ?? przedzial(teraz / MNOZNIK_KROKU ** i, teraz / MNOZNIK_KROKU ** (i + 1));

    if (!znaleziony) continue;

    let { mniejsza, wieksza } = znaleziony;
    const wiekszeSpelnia = zapasPrzy(wieksza)! >= zapasPrzy(mniejsza)!;

    for (let k = 0; k < POLOWIENIA; k++) {
      const srodek = (mniejsza + wieksza) / 2;

      if (zapasPrzy(srodek)! >= 0 === wiekszeSpelnia) wieksza = srodek;
      else mniejsza = srodek;
    }

    return { wartosc: (mniejsza + wieksza) / 2, wiekszeSpelnia };
  }

  return null;
}

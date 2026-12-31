export interface ZmianaZnaku {
  wartosc: number;
  wiekszeSpelnia: boolean;
}

interface Przedzial {
  readonly mniejsza: number;
  readonly wieksza: number;
  readonly wiekszeSpelnia: boolean;
}

type Zapas = (v: number) => number | null;

const MNOZNIK_KROKU = 1.05;

const NAJDALEJ_KROKOW = 95;

const POLOWIENIA = 60;

function miedzy(zapasPrzy: Zapas, od: number, dokad: number): Przedzial | null {
  const [mniejsza, wieksza] = [Math.min(od, dokad), Math.max(od, dokad)];
  const [a, b] = [zapasPrzy(mniejsza), zapasPrzy(wieksza)];

  return a !== null && b !== null && a * b <= 0 ? { mniejsza, wieksza, wiekszeSpelnia: b >= a } : null;
}

function brzegDziury(zapasPrzy: Zapas, policzalna: number, wDziurze: number): number {
  let [jest, niema] = [policzalna, wDziurze];

  for (let k = 0; k < POLOWIENIA; k++) {
    const srodek = (jest + niema) / 2;

    if (zapasPrzy(srodek) === null) niema = srodek;
    else jest = srodek;
  }

  return jest;
}

const obokDziury = (zapasPrzy: Zapas, { mniejsza, wieksza }: Przedzial, wDziurze: number): Przedzial | null =>
  miedzy(zapasPrzy, mniejsza, brzegDziury(zapasPrzy, mniejsza, wDziurze)) ?? miedzy(zapasPrzy, brzegDziury(zapasPrzy, wieksza, wDziurze), wieksza);

function przepolow(zapasPrzy: Zapas, p: Przedzial): Przedzial | null {
  const srodek = (p.mniejsza + p.wieksza) / 2;
  const zapas = zapasPrzy(srodek);

  if (zapas === null) return obokDziury(zapasPrzy, p, srodek);

  return zapas >= 0 === p.wiekszeSpelnia ? { ...p, wieksza: srodek } : { ...p, mniejsza: srodek };
}

export function najblizszaZmianaZnaku(zapasPrzy: Zapas, teraz: number): ZmianaZnaku | null {
  for (let i = 0; i < NAJDALEJ_KROKOW; i++) {
    let p = miedzy(zapasPrzy, teraz * MNOZNIK_KROKU ** i, teraz * MNOZNIK_KROKU ** (i + 1)) ?? miedzy(zapasPrzy, teraz / MNOZNIK_KROKU ** i, teraz / MNOZNIK_KROKU ** (i + 1));

    if (!p) continue;

    for (let k = 0; p && k < POLOWIENIA; k++) p = przepolow(zapasPrzy, p);

    return p && { wartosc: (p.mniejsza + p.wieksza) / 2, wiekszeSpelnia: p.wiekszeSpelnia };
  }

  return null;
}

export type FunkcjaPreta = 'α′' | 'β′' | 'γ′' | 'α″' | 'κ';

export const FUNKCJE_TEX: Record<FunkcjaPreta, { symbol: string; sciskany: string; bezSily: number; opis: string }> = {
  'α′': { symbol: "\\alpha'", sciskany: '\\frac{\\nu(\\sin\\nu - \\nu\\cos\\nu)}{2(1-\\cos\\nu) - \\nu\\sin\\nu}', bezSily: 4, opis: 'moment na obracanym końcu, drugi koniec utwierdzony' },
  'β′': { symbol: "\\beta'", sciskany: '\\frac{\\nu(\\nu - \\sin\\nu)}{2(1-\\cos\\nu) - \\nu\\sin\\nu}', bezSily: 2, opis: 'moment na drugim, utwierdzonym końcu' },
  'γ′': { symbol: "\\gamma'", sciskany: "\\alpha' + \\beta'", bezSily: 6, opis: 'moment od obrotu cięciwy, oba końce utwierdzone' },
  'α″': { symbol: "\\alpha''", sciskany: '\\frac{\\nu^2\\sin\\nu}{\\sin\\nu - \\nu\\cos\\nu}', bezSily: 3, opis: 'moment na obracanym końcu, na drugim przegub' },
  'κ': { symbol: '\\kappa', sciskany: '-\\nu\\,\\mathrm{tg}\\,\\nu', bezSily: 0, opis: 'moment w zamocowaniu wspornika ściskanego na wolnym końcu' },
};

const BLISKO_ZERA = 1e-2;

interface SkladnikiFunkcji {
  alfa: number;
  beta: number;
  przegub: number;
  wspornik: number;
}

function zSzeregu(nu2: number): SkladnikiFunkcji {
  return {
    alfa: 4 - (2 * nu2) / 15 - (11 * nu2 ** 2) / 6300,
    beta: 2 + nu2 / 30 + (13 * nu2 ** 2) / 12_600,
    przegub: 3 - nu2 / 5 - nu2 ** 2 / 175,
    wspornik: -nu2 - nu2 ** 2 / 3 - (2 * nu2 ** 3) / 15,
  };
}

function sciskanego(nu: number): SkladnikiFunkcji {
  const [s, c] = [Math.sin(nu), Math.cos(nu)];
  const mianownik = 2 * (1 - c) - nu * s;

  return { alfa: (nu * (s - nu * c)) / mianownik, beta: (nu * (nu - s)) / mianownik, przegub: (nu ** 2 * s) / (s - nu * c), wspornik: (-nu * s) / c };
}

function rozciaganego(nu: number): SkladnikiFunkcji {
  const [t, odwrotnosc] = [Math.tanh(nu), 1 / Math.cosh(nu)];
  const mianownik = 2 * (odwrotnosc - 1) + nu * t;

  return { alfa: (nu * (nu - t)) / mianownik, beta: (nu * (t - nu * odwrotnosc)) / mianownik, przegub: (nu ** 2 * t) / (nu - t), wspornik: nu * t };
}

export function funkcjePreta(nu2: number): Record<FunkcjaPreta, number> {
  const { alfa, beta, przegub, wspornik } = Math.abs(nu2) < BLISKO_ZERA ? zSzeregu(nu2) : nu2 > 0 ? sciskanego(Math.sqrt(nu2)) : rozciaganego(Math.sqrt(-nu2));

  return { 'α′': alfa, 'β′': beta, 'γ′': alfa + beta, 'α″': przegub, 'κ': wspornik };
}

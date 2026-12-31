import type { PolaStanu, Projekt, Tablica } from '@strzemie/silnik';

export function polaZerowe({ zbrojenie }: Projekt, x: Tablica): PolaStanu {
  const zero = new Float64Array(x.length);

  return {
    x, sily: { M: zero, V: zero, T: zero }, krzywizna: zero, ugiecie: zero, zarysowany: new Uint8Array(x.length),
    sigmaBetonuGora: zero, sigmaBetonuDol: zero, sigmaPretow: zbrojenie.prety.map(() => zero),
    sigmaStrzemion: zero, rysa: zero, rozstawRys: zero, rysaSkosna: zero, rozstawRysSkosnych: zero, yOsi: zero.map(() => Number.NaN), katSkrecenia: zero,
  };
}

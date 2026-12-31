import type { PolaStanu, Projekt } from '@strzemie/silnik';

export function polaZerowe({ zbrojenie }: Projekt, stacji: number): PolaStanu {
  const zero = new Float64Array(stacji);

  return {
    sily: { M: zero, V: zero, T: zero }, krzywizna: zero, ugiecie: zero, zarysowany: new Uint8Array(stacji),
    sigmaBetonuGora: zero, sigmaBetonuDol: zero, sigmaPretow: zbrojenie.prety.map(() => zero),
    sigmaStrzemion: zero, rysa: zero, rozstawRys: zero, rysaSkosna: zero, rozstawRysSkosnych: zero, yOsi: zero.map(() => Number.NaN), katSkrecenia: zero,
  };
}

import type { Geometria } from '../przekroj/geometria.ts';

export function szerokoscOparcia({ pasy, bw, otwor, srodniki, kawalki }: Geometria): number {
  const spod = pasy[0]?.b0 ?? bw;
  const plyta = kawalki[0];

  return otwor ? Math.min(spod, srodniki.reduce((s, q) => s + q.b + (plyta.y1 - plyta.y0), 0)) : spod;
}

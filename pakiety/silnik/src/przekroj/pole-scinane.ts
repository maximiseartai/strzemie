import type { Geometria } from './geometria.ts';

const PODZIAL = 400;

interface PasPrzekroju {
  readonly od: number;
  readonly do: number;
  readonly srodek: number;
  readonly I: number;
}

function poleScinane({ od, do: dokad, srodek, I }: PasPrzekroju, szerokosc: (t: number) => number): number {
  const krok = (dokad - od) / PODZIAL;
  let S = 0;
  let suma = 0;

  for (let i = 0; i < PODZIAL; i++) {
    const t = od + (i + 0.5) * krok;
    const b = szerokosc(t);
    const wPolowie = S + (b * krok * (t - krok / 4 - srodek)) / 2;
    const naKoncu = wPolowie + (b * krok * (t + krok / 4 - srodek)) / 2;

    if (b > 0) suma += ((S * S + 4 * wPolowie * wPolowie + naKoncu * naKoncu) * krok) / (6 * b);
    S = naKoncu;
  }

  return (I * I) / suma;
}

export const poleScinaneWPionie = (g: Geometria): number => poleScinane({ od: 0, do: g.h, srodek: g.yc, I: g.I }, (y) => g.szerokosc(y));

const przedzialNadZerem = (naPoczatku: number, naKoncu: number): readonly [number, number] => {
  if (naPoczatku < 0 && naKoncu < 0) return [1, 0];
  const przeciecie = naPoczatku / (naPoczatku - naKoncu);

  return [naPoczatku < 0 ? przeciecie : 0, naKoncu < 0 ? przeciecie : 1];
};

const wysokoscBetonu = ({ kawalki }: Geometria, z: number): number => kawalki.reduce((suma, { y0, y1, dol, gora }) => {
  const [a, b] = przedzialNadZerem(z - dol.od, z - gora.od);
  const [c, d] = przedzialNadZerem(dol.do - z, gora.do - z);

  return suma + Math.max(0, Math.min(b, d) - Math.max(a, c)) * (y1 - y0);
}, 0);

export function poleScinaneWBok(g: Geometria): number {
  const { od, do: dokad } = g.szerokoscCalkowita;

  return poleScinane({ od, do: dokad, srodek: g.zc, I: g.Ibok }, (z) => wysokoscBetonu(g, z));
}

import { naLuku, type Kontur, type XY } from '@strzemie/silnik/wspolne';

const CZESCI_LUKU = 64;

const POLOWIEN = 60;

type Os = 'x' | 'y';

interface Kawalek {
  wzdluz: readonly [number, number];
  wPoprzek: readonly [number, number];
}

function naOdcinki(kontury: readonly Kontur[], os: Os): Kawalek[] {
  const kawalek = (a: XY, b: XY): Kawalek => (os === 'x' ? { wPoprzek: [a.y, b.y], wzdluz: [a.x, b.x] } : { wPoprzek: [a.x, b.x], wzdluz: [-a.y, -b.y] });

  return kontury.flat().flatMap(({ a, b, luk }) => {
    if (!luk) return [kawalek(a, b)];

    return Array.from({ length: CZESCI_LUKU }, (_, i) => kawalek(naLuku(luk, i / CZESCI_LUKU), naLuku(luk, (i + 1) / CZESCI_LUKU)));
  });
}

interface PonadPoziomem {
  A: number;
  S: number;
}

function ponad(kawalki: readonly Kawalek[], poziom: number): PonadPoziomem {
  let [A, S] = [0, 0];

  for (const { wPoprzek: [v1, v2], wzdluz: [u1, u2] } of kawalki) {
    const [g1, g2] = [Math.max(v1, poziom), Math.max(v2, poziom)];

    if (g1 === g2) continue;
    const w = (v: number): number => u1 + ((u2 - u1) * (v - v1)) / (v2 - v1);
    const srodek = (g1 + g2) / 2;
    A += ((g2 - g1) * (w(g1) + w(g2))) / 2;
    S += ((g2 - g1) * (w(g1) * (g1 - poziom) + 4 * w(srodek) * (srodek - poziom) + w(g2) * (g2 - poziom))) / 6;
  }

  return { A, S };
}

export function wskaznikPlastyczny(kontury: readonly Kontur[], os: Os): number {
  const kawalki = naOdcinki(kontury, os);
  const v = kawalki.flatMap((k) => k.wPoprzek);
  let [dol, gora] = [Math.min(...v), Math.max(...v)];
  const calosc = ponad(kawalki, dol);
  const spod = dol;

  for (let i = 0; i < POLOWIEN; i++) {
    const srodek = (dol + gora) / 2;

    if (ponad(kawalki, srodek).A > calosc.A / 2) dol = srodek;
    else gora = srodek;
  }

  return 2 * ponad(kawalki, dol).S - (calosc.S - calosc.A * (dol - spod));
}

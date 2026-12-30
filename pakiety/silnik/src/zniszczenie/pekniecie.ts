/** Kształt pęknięcia. Jedno miejsce, z którego biorą go fizyka, siatka 3D i odłamki. Wymiary w m. */
import type { Pekniecie } from './typy.ts';

/** Powtarzalny ciąg liczb od 0 do 1 (mulberry32). */
export function losowe(ziarno: number): () => number {
  let a = ziarno >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ta sama belka daje zawsze to samo ziarno (FNV-1a). */
export function ziarnoZ(dane: unknown): number {
  const tekst = JSON.stringify(dane);
  let h = 0x811c9dc5;
  for (let i = 0; i < tekst.length; i++) h = Math.imul(h ^ tekst.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Jak bardzo rysa ukośna jest bardziej stroma w środku niż przy końcach. research/08, W12. */
const WYGIECIE_S = 0.4;

/** Położenie środka pęknięcia wzdłuż belki na wysokości `y` i w odległości `z` od osi. */
export function srodekPekniecia(p: Pekniecie, h: number, b: number, y: number, z: number): number {
  switch (p.ksztalt) {
    case 'poprzeczne': {
      // Rysa od zginania lekko się wije: na filmie UDES-NZ odchyla się o ok. 0,1 h.
      const faza = 7.3 * p.x;
      const doSciskanej = Math.min(Math.max(p.strona === 'dol' ? y / h : 1 - y / h, 0), 1);
      return p.odX + (p.doX - p.odX) * doSciskanej ** 2 + 0.035 * h * (Math.sin(4.4 * doSciskanej + faza) - Math.sin(faza + 4.4));
    }
    case 'ukosne': {
      const sciskana = p.strona === 'dol' ? h : 0;
      const u = Math.min(Math.max((y - p.yPretow) / (sciskana - p.yPretow), 0), 1);
      const v = 2 * u - 1;
      const naS = (w: number) => p.odX + ((p.doX - p.odX) * (1 + (1 - WYGIECIE_S) * w + WYGIECIE_S * w ** 3)) / 2;
      const w0 = 2 * ((h / 2 - p.yPretow) / (sciskana - p.yPretow)) - 1;
      // Poprawka przesuwa krzywą na xSrodka w połowie wysokości i znika na obu końcach.
      return naS(v) + ((p.xSrodka - naS(w0)) * (1 - v * v)) / (1 - w0 * w0);
    }
    case 'spiralne': {
      // Rysa obiega trzy ściany, a czwarta zamyka się jak zawias, więc powierzchnia pęknięcia jest wichrowata.
      const polowa = (p.doX - p.odX) / 2;
      const wGore = p.strona === 'dol' ? h - y : y;
      return (p.odX + p.doX) / 2 - ((2 * z) / b) * p.skret * (polowa - (wGore * 2 * polowa) / (2 * h + b));
    }
    default:
      return p.ksztalt satisfies never;
  }
}

/** Połowa długości pokruszonego betonu na wysokości `y`. Kształt soczewki, najgłębszej w środku. */
export function polowaZmiazdzenia({ zmiazdzenie: { dlugosc, glebokosc }, strona }: Pekniecie, h: number, y: number): number {
  const odKrawedzi = strona === 'dol' ? h - y : y;
  return glebokosc > 0 && odKrawedzi < glebokosc ? (dlugosc / 2) * Math.sqrt(1 - Math.max(odKrawedzi, 0) / glebokosc) : 0;
}

/** Gdzie kończy się część belki leżąca po podanej stronie pęknięcia. */
export function brzegPekniecia(p: Pekniecie, h: number, b: number, strona: 'lewa' | 'prawa', y: number, z: number): number {
  const srodek = srodekPekniecia(p, h, b, y, z);
  const kierunek = strona === 'lewa' ? -1 : 1;
  if (p.odspojenieDo !== null && (p.strona === 'dol' ? y < p.yPretow : y > p.yPretow)) {
    // Beton pod oderwanymi prętami nie trzyma się żadnej części. Leży na podporze albo odpada kawałkami.
    const [a, c] = [Math.min(p.odX, p.odspojenieDo), Math.max(p.odX, p.odspojenieDo)];
    return strona === 'lewa' ? a : c;
  }
  return p.naPodporze === strona ? srodek : srodek + kierunek * polowaZmiazdzenia(p, h, y);
}

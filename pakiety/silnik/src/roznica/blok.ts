/** Nośność na zginanie z prostokątnym wykresem naprężeń, 3.1.7(3). Strzemię sprawdza belkę parabolą, a na zajęciach i w wielu programach liczy się tak. */
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import { fcd, fyd, type Strona } from '../sgn/wspolne.ts';

/** kNm. Pręty ściskane pomijamy tak samo jak w metodzie ogólnej, gdy strzemiona są za rzadkie, żeby je utrzymać. */
export function nosnoscBlokiem(model: Model, sekcja: Sekcja, strona: Strona): number {
  const { beton, stal } = model;
  const { pasma, h } = pracujacy(model, sekcja, strona);
  const fc = beton.eta * fcd(model);
  const fy = fyd(model);
  const odKrawedzi = (y: number) => (strona === 'dol' ? h - y : y);
  const prety = sekcja.prety.map((p) => ({ t: odKrawedzi(p.y), As: p.As, trzymany: sekcja.strzemiona !== null && sekcja.strzemiona.rozstaw <= 15 * p.srednica }));
  if (prety.length === 0) return 0;

  /** Siła w betonie i jej moment względem ściskanej krawędzi. */
  const beton0 = (a: number) => pasma.reduce((s, { y0, y1, b }) => {
    const [od, doo] = strona === 'dol' ? [h - y1, h - y0] : [y0, y1];
    const koniec = Math.min(doo, a);
    return koniec > od ? { F: s.F + fc * b * (koniec - od), S: s.S + (fc * b * (koniec ** 2 - od ** 2)) / 2 } : s;
  }, { F: 0, S: 0 });
  const sila = (p: (typeof prety)[number], x: number): number => {
    const sigma = Math.min(Math.max((stal.Es * beton.epsCu3 * (p.t - x)) / x, -fy), fy);
    if (sigma >= 0) return p.As * sigma;
    return p.trzymany ? p.As * (sigma + (p.t < beton.lambda * x ? fc : 0)) : 0;
  };
  let [a, b] = [1e-6, Math.max(...prety.map((p) => p.t))];
  for (let i = 0; i < 60; i++) {
    const x = (a + b) / 2;
    if (beton0(beton.lambda * x).F > prety.reduce((s, p) => s + sila(p, x), 0)) b = x;
    else a = x;
  }
  const x = (a + b) / 2;
  return (prety.reduce((s, p) => s + sila(p, x) * p.t, 0) - beton0(beton.lambda * x).S) / 1e6;
}

/**
 * Pole prętów rozciąganych na głębokości `d`, które z tym samym prostokątnym wykresem przenoszą moment `M`, kNm. Bez prętów ściskanych, mm².
 * NaN = beton nie zrównoważy takiego momentu.
 */
export function zbrojenieBlokiem(model: Model, sekcja: Sekcja, strona: Strona, M: number, d: number): number {
  const { pasma, h } = pracujacy(model, sekcja, strona);
  const fc = model.beton.eta * fcd(model);
  const odKrawedzi = pasma.map(({ y0, y1, b }) => (strona === 'dol' ? { od: h - y1, do: h - y0, b } : { od: y0, do: y1, b })).sort((a, b) => a.od - b.od);
  let zostalo = M * 1e6;
  let F = 0;
  for (const p of odKrawedzi) {
    const koniec = Math.min(p.do, d);
    if (koniec <= p.od) break;
    const cale = fc * p.b * (koniec - p.od) * (d - (koniec + p.od) / 2);
    if (cale < zostalo) {
      zostalo -= cale;
      F += fc * p.b * (koniec - p.od);
      continue;
    }
    // Ściskana jest tylko część tego pasma, o wysokości z równania kwadratowego.
    const ramie = d - p.od;
    return (F + fc * p.b * (ramie - Math.sqrt(ramie ** 2 - (2 * zostalo) / (fc * p.b)))) / fyd(model);
  }
  return NaN;
}

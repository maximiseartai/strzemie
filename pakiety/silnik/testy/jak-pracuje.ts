import { pracujacy, type Model, type Sekcja } from '../src/model.ts';
import { nosnoscZginania } from '../src/sgn/index.ts';
import type { Strona } from '../src/sgn/wspolne.ts';

export function jakPracuje(model: Model, sekcja: Sekcja, strona: Strona): string {
  const { x, postac } = nosnoscZginania(model, sekcja, strona);
  const { beton: { epsCu2 }, geometria: { h }, stal: { Es, fyk }, projekt: { parametry: { gammaS } } } = model;
  const rzedy = [...new Map(sekcja.prety.map((p) => [`${p.indeksGrupy}/${p.y}`, p])).values()];
  const odSciskanej = rzedy.map((p) => (strona === 'dol' ? h - p.y : p.y));
  const skrajny = odSciskanej.indexOf(Math.max(...odSciskanej));

  const praca = odSciskanej.map((t) => {
    const eps = (epsCu2 * (t - x)) / x;

    return [Math.sign(eps), Math.abs(eps) * Es >= fyk / gammaS];
  });

  const pasma = pracujacy(model, sekcja, strona).pasma.map(({ y0, y1 }) => (strona === 'dol' ? h - y1 : y0) < x);

  return JSON.stringify([postac, skrajny, praca, pasma]);
}

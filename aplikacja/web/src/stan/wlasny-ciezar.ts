/** Belka, która nie unosi samej siebie. */
import { probaModelu, zbudujModel, type Model, type Proba } from '@strzemie/silnik';

/**
 * Próba zaczyna się od belki, która wisi pod własnym ciężarem. Gdy nie unosi nawet jego, silnik odmawia, ale taka belka też gdzieś pęka.
 * Jej ciężar podajemy wtedy jako zwykłe obciążenie i razem z resztą rośnie od zera. null = belka jednak wisi.
 */
export function probaPodCiezarem(model: Model, materialy: Proba['materialy']): { model: Model; proba: Proba } | null {
  const { projekt, geometria } = model;
  if (!projekt.ciezarWlasny) return null;
  const q = geometria.A * 1e-6 * projekt.materialy.ciezar;
  const zastepczy = zbudujModel({
    ...projekt, ciezarWlasny: false,
    obciazenia: [...projekt.obciazenia, { id: 'ciezar-jako-obciazenie', nazwa: 'Ciężar własny', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: projekt.belka.dlugosc, q1: q, q2: q, mimosrod: 0 }],
  });
  const w = probaModelu(zastepczy, { materialy });
  // Obraz czyta pola w stacjach prawdziwej belki.
  return w.ok && w.proba.mnoznikGraniczny <= 1 && zastepczy.x.length === model.x.length ? { model: zastepczy, proba: w.proba } : null;
}

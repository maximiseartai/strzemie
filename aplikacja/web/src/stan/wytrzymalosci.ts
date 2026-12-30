/** Wytrzymałości, do których ekran odnosi naprężenia. Bryła i panel przekroju biorą je stąd, więc pokazują to samo co silnik. */
import { wspolczynnikiMaterialow, type IdStanu, type Model, type Sytuacja } from '@strzemie/silnik';

/** MPa, wszystkie dodatnie. */
export interface Wytrzymalosci {
  fc: number;
  fct: number;
  fy: number;
  fyw: number;
}

/**
 * Obciążenia obliczeniowe porównujemy z obliczeniową wytrzymałością, a prawdziwe z charakterystyczną. `sytuacja` to ta, z której silnik
 * wziął stan obliczeniowy: przy obciążeniu wyjątkowym współczynniki materiałów są mniejsze.
 */
export function wytrzymalosciStanu({ projekt: { parametry }, beton, stal, stalStrzemion }: Model, stan: IdStanu, sytuacja: Sytuacja = 'trwala'): Wytrzymalosci {
  const obliczeniowe = stan === 'sgn';
  const { gammaC, gammaS } = obliczeniowe ? wspolczynnikiMaterialow(parametry, sytuacja) : { gammaC: 1, gammaS: 1 };
  return { fc: (beton.fck * (obliczeniowe ? parametry.alfaCC : 1)) / gammaC, fct: beton.fctm, fy: stal.fyk / gammaS, fyw: stalStrzemion.fyk / gammaS };
}

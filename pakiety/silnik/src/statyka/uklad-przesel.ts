/** Które przęsła są obciążone, gdy w wybranym miejscu moment albo siła poprzeczna jest największa. Na zajęciach rysuje się te układy obok obwiedni. */
import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import type { Model } from '../model.ts';
import { przypadkiPodstawowe, type Przypadek } from './belka.ts';
import { najgorszyUkladStanu } from './kombinacje.ts';
import { podzialZginania } from './uklad.ts';

export interface PrzesloWUkladzie {
  od: number;
  do: number;
  /** Czy stoi na nim obciążenie zmienne. Stałe jest zawsze na całej belce. */
  obciazone: boolean;
}

const pamiec = new WeakMap<Model, { przypadki: Przypadek[]; przesla: { od: number; do: number }[] } | null>();

function przygotuj(model: Model) {
  let gotowe = pamiec.get(model);
  if (gotowe === undefined) {
    const [podzial, statyka] = [podzialZginania(model), przypadkiPodstawowe(model)];
    gotowe = podzial.ok && statyka.ok
      ? { przypadki: statyka.wartosc, przesla: podzial.wartosc.przesla.map((p) => ({ od: model.x[p.od]!, do: model.x[p.do]! })) } : null;
    pamiec.set(model, gotowe);
  }
  return gotowe;
}

/**
 * null = nie ma czego wybierać: belka ma jedno przęsło albo nic się po niej nie zmienia.
 * @param stacja indeks w `model.x`
 * @param znak 1 = szukamy największej wartości, -1 = najmniejszej
 */
export function ukladPrzesel(model: Model, sila: 'M' | 'V', stacja: number, znak: 1 | -1): PrzesloWUkladzie[] | null {
  const gotowe = przygotuj(model);
  if (!gotowe || gotowe.przesla.length < 2) return null;
  const { przypadki, przesla } = gotowe;
  const zmienne = przypadki.map((p) => p.przeslo !== null && TABELA_ODDZIALYWAN[p.dzialanie].grupa !== 'stale');
  if (!zmienne.some(Boolean)) return null;
  const skutki = przypadki.map((p) => znak * p.sily[sila][stacja]!);
  const { mnozniki } = najgorszyUkladStanu(model, przypadki, 'sgn', skutki);
  // Przęsło, od którego w tym miejscu nic nie przychodzi, zostaje puste, choć kombinacja go nie wyklucza.
  const prog = 1e-6 * skutki.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return przesla.map((p, nr) => ({ ...p, obciazone: przypadki.some((q, k) => zmienne[k] && q.przeslo === nr && mnozniki[k]! > 0 && skutki[k]! > prog) }));
}

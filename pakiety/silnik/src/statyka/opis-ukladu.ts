/** Jednym zdaniem: na których przęsłach stoją obciążenia zmienne w układzie, który zdecydował o wyniku. */
import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import type { Model } from '../model.ts';
import type { Przypadek } from './belka.ts';
import { podzialZginania, type Odcinek } from './uklad.ts';

/** Numer liczy wszystkie części belki od lewej, także wsporniki. */
export const nazwaCzesci = ({ rodzaj, prowadzony }: Pick<Odcinek, 'rodzaj' | 'prowadzony'>, numer: number): string =>
  (rodzaj === 'przeslo' || prowadzony ? `przęsło ${numer}` : rodzaj === 'wspornikLewy' ? 'lewy wspornik' : 'prawy wspornik');

export function opisUkladu(model: Model, przypadki: readonly Przypadek[], mnozniki: ArrayLike<number>): string {
  const podzial = podzialZginania(model);
  if (!podzial.ok) return '';
  const { przesla } = podzial.wartosc;
  const gdzie = new Map<string, { nazwa: string; miejsca: Set<number>; caly: boolean; x: number | null }>();
  /** Obciążenia, które w tym układzie działają przeciwnie, niż je wpisano. */
  const odwrocone = new Set(przypadki.flatMap((p, k) => (p.zwrot === -1 && mnozniki[k] !== 0 ? [p.idObciazenia] : [])));
  przypadki.forEach((p, k) => {
    if (TABELA_ODDZIALYWAN[p.dzialanie].grupa === 'stale') return;
    if (p.zwrot && (p.zwrot === -1) !== odwrocone.has(p.idObciazenia)) return;
    let o = gdzie.get(p.idObciazenia);
    if (!o) {
      const obciazenie = model.projekt.obciazenia.find((q) => q.id === p.idObciazenia);
      gdzie.set(p.idObciazenia, (o = { nazwa: `${obciazenie?.nazwa || TABELA_ODDZIALYWAN[p.dzialanie].nazwa}${odwrocone.has(p.idObciazenia) ? ' (z przeciwnej strony)' : ''}`, miejsca: new Set(), caly: true, x: null }));
    }
    if (mnozniki[k] === 0) {
      if (p.polozenie === null) o.caly = false;
      return;
    }
    if (p.przeslo !== null) o.miejsca.add(p.przeslo);
    else if (p.polozenie !== null) o.x = p.polozenie;
    else przesla.forEach((_, i) => o.miejsca.add(i));
  });
  if (gdzie.size === 0) return 'Działają tylko obciążenia stałe.';

  const nazwa = (i: number) => nazwaCzesci(przesla[i]!, i + 1);
  const opisy = [...gdzie.values()].map(({ nazwa: n, miejsca, caly, x }) => {
    const miejsce = x !== null ? `z pierwszą osią w x = ${x.toFixed(2).replace('.', ',')} m`
      : miejsca.size === 0 ? null : caly ? 'wszędzie, gdzie je położono' : `tylko tu: ${[...miejsca].sort((a, b) => a - b).map(nazwa).join(', ')}`;
    return { n, miejsce };
  });
  const rozne = new Set(opisy.map((o) => o.miejsce));
  if (rozne.size === 1) {
    const [miejsce] = rozne;
    return miejsce === null ? 'Najgorzej jest bez obciążeń zmiennych.' : `Obciążenia zmienne działają ${miejsce}.`;
  }
  return `Obciążenia zmienne: ${opisy.map(({ n, miejsce }) => `„${n}” ${miejsce ?? 'nie działa'}`).join('; ')}.`;
}

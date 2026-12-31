import { TABELA_ODDZIALYWAN, ZDANIE_O_DACHU } from '../dane/oddzialywania.ts';
import type { Model } from '../model.ts';
import type { Przypadek } from './belka.ts';
import { uzytkoweDachuOsobno } from './kombinacje.ts';
import { podzialZginania, type Odcinek } from './uklad.ts';
import { pl } from '../zapis.ts';

export const nazwaCzesci = ({ rodzaj, prowadzony }: Pick<Odcinek, 'rodzaj' | 'prowadzony'>, numer: number): string =>
  (rodzaj === 'przeslo' || prowadzony ? `przęsło ${numer}` : rodzaj === 'wspornikLewy' ? 'lewy wspornik' : 'prawy wspornik');

interface Obciazenie {
  nazwa: string;
  miejsca: Set<string>;
  caly: boolean;
  osPojazduX: number | null;
  dziala: boolean;
}

const zmienne = (p: Przypadek): boolean => TABELA_ODDZIALYWAN[p.dzialanie].grupa !== 'stale';

function miejsce({ miejsca, caly, osPojazduX, dziala }: Obciazenie): string | null {
  if (osPojazduX !== null) return `z pierwszą osią w x = ${pl(osPojazduX, 2)} m`;

  if (!dziala) return null;

  return caly ? 'wszędzie, gdzie je położono' : `tylko tu: ${[...miejsca].join(', ')}`;
}

function zdanie(obciazenia: readonly Obciazenie[]): string {
  if (obciazenia.length === 0) return 'Działają tylko obciążenia stałe';
  const [pierwsze, ...inne] = new Set(obciazenia.map(miejsce));

  if (inne.length > 0) return `Obciążenia zmienne: ${obciazenia.map((o) => `„${o.nazwa}” ${miejsce(o) ?? 'nie działa'}`).join('; ')}`;

  return pierwsze ? `Obciążenia zmienne działają ${pierwsze}` : 'Najgorzej jest bez obciążeń zmiennych';
}

export function opisUkladu(model: Model, przypadki: readonly Przypadek[], mnozniki: ArrayLike<number>): string {
  const podzial = podzialZginania(model);

  if (!podzial.ok) return '';
  const { przesla } = podzial.wartosc;
  const czesci = przesla.map((odcinek, i) => nazwaCzesci(odcinek, i + 1));
  const dzialajacy = przypadki.find((_, k) => mnozniki[k] !== 0);
  const odwrocone = new Set(przypadki.flatMap((p, k) => (p.zwrot === -1 && mnozniki[k] !== 0 ? [p.idObciazenia] : [])));
  const gdzie = new Map<string, Obciazenie>();

  const opisane = (p: Przypadek): Obciazenie => {
    const klucz = p.grupa ?? p.idObciazenia;
    const jest = gdzie.get(klucz);

    if (jest) return jest;
    const rodzaj = TABELA_ODDZIALYWAN[p.dzialanie].nazwa;
    const wlasna = p.zUkladu?.nazwaSchematu ?? model.projekt.obciazenia.find((q) => q.id === p.idObciazenia)?.nazwa;
    const nowe: Obciazenie = { nazwa: `${(p.grupa === undefined && wlasna) || rodzaj}${odwrocone.has(p.idObciazenia) ? ' (z przeciwnej strony)' : ''}`, miejsca: new Set(), caly: true, osPojazduX: null, dziala: false };
    gdzie.set(klucz, nowe);

    return nowe;
  };

  przypadki.forEach((p, k) => {
    const innaRama = dzialajacy !== undefined && p.wersja !== dzialajacy.wersja;

    if (!zmienne(p) || innaRama || (p.zwrot && (p.zwrot === -1) !== odwrocone.has(p.idObciazenia))) return;
    const o = opisane(p);

    if (mnozniki[k] === 0) {
      if (p.polozenie === null && p.grupa === undefined) o.caly = false;

      return;
    }

    o.dziala = true;

    if (p.grupa !== undefined && p.zUkladu) o.nazwa = p.zUkladu.nazwaSchematu;

    if (p.polozenie !== null) o.osPojazduX = p.polozenie;
    else if (p.zUkladu?.pret) o.miejsca.add(`pręt ${p.zUkladu.pret}`);
    else if (p.przeslo !== null) o.miejsca.add(czesci[p.przeslo]!);
    else czesci.forEach((nazwa) => o.miejsca.add(nazwa));
  });

  const przechyl = dzialajacy?.zUkladu?.przechyl;

  return `${zdanie([...gdzie.values()])}${przechyl ? `. Rama ma ${przechyl}` : ''}.${uzytkoweDachuOsobno(przypadki) ? ` ${ZDANIE_O_DACHU}` : ''}`;
}

import { czemuBezOceny } from '@strzemie/edycja/ocena-pretow';
import { klockiPreta, maNaprezenia, naprezeniePreta, type NaprezeniePreta } from '@strzemie/edycja/naprezenia-preta';
import { materialPreta } from '@strzemie/edycja/material';
import { dlugosc, pret } from '@strzemie/edycja/uklad';
import type { Uklad } from '@strzemie/uklady';
import { BladNarzedzia } from '../typ.ts';
import { liczba, wTekscie, zaokraglij, type Liczba } from '../wspolne.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';
import { policzonyUklad } from './sily-ramy.ts';
import { naEkranie } from './tabele-ramy.ts';

const NAJWIECEJ_PRETOW = 12;

export interface PytanieONaprezenia {
  readonly pret?: string | undefined;
  readonly x?: number | undefined;
  readonly schemat?: string | undefined;
}

export interface Naprezenia {
  readonly liczby: Liczba[];
  readonly zdania: string[];
}

const ZNAK = 'Naprężenie jest sprężyste, z siły podłużnej i zginania, na krawędzi przekroju. Dodatnie rozciąga, ujemne ściska.';

function czemuNie(u: Uklad, id: string): BladNarzedzia {
  const p = pret(u, id);

  if (materialPreta(u, p)?.rodzaj === 'beton') return new BladNarzedzia(zdanie`Pręt ${idy([id])} jest z betonu, a beton się rysuje, więc naprężenie sprężyste nic by o nim nie mówiło. Zapytaj o warunki z polem element.`);

  return new BladNarzedzia(klockiPreta(u, p) ? zdanie`Pręt ${idy([id])} nie ma materiału, więc naprężeń nie ma.` : zdanie`Przekrój pręta ${idy([id])} jest podany samą sztywnością albo polem i momentem, bez kształtu. Nadaj mu profil, a naprężenia się policzą.`);
}

const jednegoPreta = (id: string, n: NaprezeniePreta): Liczba[] => {
  const gdzie = `${id}, x = ${wTekscie(n.x)} m`;
  const sily = [['N', n.sily.N, 'kN'], ['M', n.sily.M, 'kNm'], ['M w bok', n.sily.Mbok, 'kNm'], ['V', n.sily.V, 'kN'], ['V w bok', n.sily.Vbok, 'kN']] as const;

  return [liczba(`naprężenie największe w ${gdzie}`, n.mpa, 'MPa', n.skad), ...sily.flatMap(([co, v, j]) => (v === 0 ? [] : [liczba(`${co} w ${gdzie}`, v, j, n.skad)]))];
};

export function naprezeniaWPretach(u: Uklad, { pret: id, x, schemat }: PytanieONaprezenia): Naprezenia {
  const { rama: w, co } = naEkranie(u, schemat);
  const { ostrzezenia } = policzonyUklad(u);

  if (id === undefined && x !== undefined) throw new BladNarzedzia(zdanie`Miejsce x podaje się razem z polem pret.`);

  if (id !== undefined && !u.prety.some((p) => p.id === id)) throw new BladNarzedzia(zdanie`Nie ma pręta ${cudze(id)}. Są: ${idy(u.prety.map((p) => p.id))}.`);

  if (id !== undefined && x !== undefined && x > dlugosc(u, pret(u, id))) throw new BladNarzedzia(zdanie`Pręt ${idy([id])} ma ${zaokraglij(dlugosc(u, pret(u, id)))} m, a x = ${x} m leży poza nim.`);

  if (id !== undefined && !maNaprezenia(u, pret(u, id))) throw czemuNie(u, id);
  const badane = id === undefined ? u.prety.filter((p) => maNaprezenia(u, p)) : [pret(u, id)];

  if (badane.length === 0) throw czemuNie(u, u.prety[0]!.id);

  const wyniki = badane.flatMap((p) => {
    const n = naprezeniePreta({ u, w, co }, p.id, x ?? null);

    return n ? [{ p, n }] : [];
  }).toSorted((a, b) => Math.abs(b.n.mpa) - Math.abs(a.n.mpa));

  const bezOceny = new Set(wyniki.flatMap(({ p }) => czemuBezOceny(u, p) ?? []));

  return {
    liczby: id === undefined ? wyniki.slice(0, NAJWIECEJ_PRETOW).map(({ p, n }) => liczba(`naprężenie największe w ${p.id}, x = ${wTekscie(n.x)} m`, n.mpa, 'MPa', n.skad)) : wyniki.flatMap(({ p, n }) => jednegoPreta(p.id, n)),
    zdania: [
      ZNAK, ...bezOceny, ...(badane.length < u.prety.length && id === undefined ? ['Pręty z betonu i z przekrojem bez kształtu pominięto.'] : []),
      ...(id === undefined && wyniki.length > NAJWIECEJ_PRETOW ? [`Pokazano ${NAJWIECEJ_PRETOW} z ${wyniki.length} prętów, od największego naprężenia.`] : []), ...ostrzezenia,
    ],
  };
}

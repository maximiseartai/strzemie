import { obwiednie, type Pokaz, type RamaNaEkranie } from '@strzemie/edycja/obwiednia';
import { tabeleKonstrukcji, type IdTabeli, type TabelaKonstrukcji } from '@strzemie/edycja/tabele-ramy';
import { schematy } from '@strzemie/edycja/schematy';
import { pretyPoNazwie, wezelPoNazwie } from '@strzemie/edycja/nazwy';
import { ciagPreta, stanTeraz, type Uklad } from '@strzemie/uklady';
import { z } from 'zod';
import { BladNarzedzia } from '../typ.ts';
import { liczba, zmierzona, zZmierzona, type Liczba } from '../wspolne.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';
import { BEZ_WSPOLCZYNNIKOW, policzonyUklad } from './sily-ramy.ts';

export const zTabela = z.object({
  nazwa: z.string(),
  zrodlo: z.string().min(1),
  kolumny: z.array(z.string()).describe('nagłówek i jednostka, w kolejności wartości'),
  wiersze: z.array(z.object({ id: z.string(), wiersz: z.string(), wartosci: z.array(zZmierzona) })),
});

export type Tabela = z.output<typeof zTabela>;

export interface CzescRamy {
  readonly id?: string | undefined;
  readonly schemat?: string | undefined;
}

export interface TabelaZeZdaniami {
  readonly tabela: Tabela;
  readonly zdania: string[];
}

const NAJWIECEJ_WIERSZY = 50;

export interface ZeZrodlem {
  readonly rama: RamaNaEkranie;
  readonly co: Pokaz;
  readonly zrodlo: string;
}

export function naEkranie(u: Uklad, schemat: string | undefined): ZeZrodlem {
  const { w } = policzonyUklad(u);

  if (schemat !== undefined) {
    const wybrany = schematy(u).find((q) => q.p.id === schemat || q.symbol === schemat);

    if (!wybrany) throw new BladNarzedzia(zdanie`Nie ma schematu ${cudze(schemat)}. Są: ${idy(u.przypadki.map((p) => p.id))}.`);

    return { rama: { policzony: w, teraz: w.stany[u.przypadki.indexOf(wybrany.p)]! }, co: { schemat: wybrany.p.id }, zrodlo: `sam schemat ${wybrany.symbol}, bez współczynników` };
  }

  const obwiednia = u.obwiednia ? obwiednie(u, 'sgn') : null;

  return { rama: { policzony: w, teraz: stanTeraz(w), ...(obwiednia && { obwiednia }) }, co: obwiednia ? 'obwiednia' : 'razem', zrodlo: BEZ_WSPOLCZYNNIKOW };
}

interface Znaleziona {
  readonly tabela: TabelaKonstrukcji;
  readonly zrodlo: string;
}

function znajdz(u: Uklad, jaka: IdTabeli, schemat: string | undefined): Znaleziona {
  const { rama, zrodlo } = naEkranie(u, schemat);
  const tabela = tabeleKonstrukcji(u, rama).find((t) => t.id === jaka);

  if (!tabela) throw new BladNarzedzia(zdanie`Ta konstrukcja nie ma tej tabeli: wszystkie jej wartości są zerowe albo to kratownica, która pracuje tylko osiowo.`);

  return { tabela, zrodlo: tabela.skad || zrodlo };
}

const naglowek = ({ naglowek: co, jednostka }: TabelaKonstrukcji['kolumny'][number]): string => `${co} [${jednostka}]`;

function idWTabeli(u: Uklad, jaka: IdTabeli, nazwa: string): ReadonlySet<string> {
  const prety = pretyPoNazwie(u, nazwa).map((p) => p.id);
  const wezel = wezelPoNazwie(u, nazwa);

  return new Set([nazwa, ...(jaka === 'ugiecia' ? prety.flatMap((id) => ciagPreta(u, id)) : prety), ...(wezel ? [wezel.id] : [])]);
}

export function tabelaRamy(u: Uklad, jaka: IdTabeli, { id, schemat }: CzescRamy): TabelaZeZdaniami {
  const { tabela, zrodlo } = znajdz(u, jaka, schemat);
  const szukane = id === undefined ? null : idWTabeli(u, jaka, id);
  const wybrane = szukane === null ? tabela.wiersze : tabela.wiersze.filter((w) => szukane.has(w.rzecz.id) || szukane.has(w.klucz));

  if (wybrane.length === 0) throw new BladNarzedzia(zdanie`W tej tabeli nie ma ${cudze(id ?? '')}. Są: ${idy([...new Set(tabela.wiersze.map((w) => w.rzecz.id))])}.`);

  return {
    tabela: { nazwa: tabela.nazwa, zrodlo, kolumny: tabela.kolumny.map(naglowek), wiersze: wybrane.slice(0, NAJWIECEJ_WIERSZY).map((w) => ({ id: w.rzecz.id, wiersz: [w.nazwa, w.miejsce].filter(Boolean).join(', '), wartosci: w.wartosci.map(zmierzona) })) },
    zdania: wybrane.length > NAJWIECEJ_WIERSZY ? [`Pokazano ${NAJWIECEJ_WIERSZY} z ${wybrane.length} wierszy. O pozostałe zapytaj z polem id.`] : [],
  };
}

export function reakcjeRamy(u: Uklad): Liczba[] {
  const { tabela, zrodlo } = znajdz(u, 'reakcje', undefined);

  return tabela.wiersze.flatMap((w) => tabela.kolumny.map((k, i) => liczba(`reakcja w ${w.nazwa}, ${k.naglowek}`, w.wartosci[i]!, k.jednostka, zrodlo)));
}

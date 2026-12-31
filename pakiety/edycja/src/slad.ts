import { jestLista, jestPolami, jestTekstem, type Json } from './json.ts';
import type { Tresc } from '@strzemie/dokumenty';
import type { ZmianaAgenta } from '@strzemie/silnik';

const NAJWIECEJ_ZMIAN = 60;

const NAJWIECEJ_W_ZDANIU = 12;

export function zeSladem<T extends Tresc>(przed: Pick<Tresc, 'agent'> | null, po: T, zmiana: ZmianaAgenta): T {
  const { agent: _, ...tresc } = po;

  return { ...tresc, agent: [...(przed?.agent ?? []), zmiana].slice(-NAJWIECEJ_ZMIAN) } as T;
}

export const zDotychczasowymSladem = <T extends Tresc>(tresc: T, zmiana: ZmianaAgenta): T => zeSladem(tresc, tresc, zmiana);

export function zachowajWspolne<T extends Json>(stare: Json, nowe: T): T {
  if (Object.is(stare, nowe)) return nowe;

  if (jestLista(stare) && jestLista(nowe)) {
    const poId = new Map(stare.flatMap((v) => (jestPolami(v) && jestTekstem(v.id) ? [[v.id, v] as const] : [])));
    const lista = nowe.map((v, i) => zachowajWspolne(jestPolami(v) && jestTekstem(v.id) ? poId.get(v.id) : stare[i], v));

    return (lista.length === stare.length && lista.every((v, i) => v === stare[i]) ? stare : lista) as T;
  }

  if (!jestPolami(stare) || !jestPolami(nowe)) return nowe;
  const klucze = Object.keys(nowe).filter((k) => nowe[k] !== undefined);
  const zlaczone = Object.fromEntries(klucze.map((k) => [k, zachowajWspolne(stare[k], nowe[k])]));

  return (klucze.length === Object.keys(stare).filter((k) => stare[k] !== undefined).length && klucze.every((k) => zlaczone[k] === stare[k]) ? stare : zlaczone) as T;
}

const dzien = (iso: string): string => new Date(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric', year: 'numeric' });

export function zdanieAgenta(zmiany: readonly ZmianaAgenta[] | undefined): string | null {
  if (!zmiany?.length) return null;
  const kto = [...new Set(zmiany.map((z) => z.kto))].join(', ');
  const [od, dokad] = [dzien(zmiany[0]!.kiedy), dzien(zmiany.at(-1)!.kiedy)];
  const wszystkie = [...new Set(zmiany.map((z) => z.co))];
  const pominiete = Math.max(wszystkie.length - NAJWIECEJ_W_ZDANIU, 0);
  const co = wszystkie.slice(-NAJWIECEJ_W_ZDANIU);

  return `Z pomocą agenta AI (${kto}) ${od === dokad ? od : `od ${od} do ${dokad}`} zmieniono: ${co.join('; ')}${pominiete > 0 ? ` i wcześniej ${pominiete} innych rzeczy` : ''}. Obliczenia wykonało Strzemię.`;
}

export const teSame = (a: Json, b: Json): boolean => zachowajWspolne(a, b) === a;

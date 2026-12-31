import { jestLiczba, jestLista, jestPolami, jestTekstem, type Json, type PolaJson } from '@strzemie/edycja/json';
import type { Cel } from './cel.ts';
import { pole } from './pola.ts';
import { krokiSciezki, nazwaElementuListy } from './sciezka.ts';

const KROTKO = 40;

const JEDEN_Z = new Map([['podpory', 'podpora'], ['przeguby', 'przegub'], ['wezly', 'węzeł'], ['prety', 'pręt'], ['obciazenia', 'obciążenie'], ['otwory', 'otwór'], ['obrys', 'naroże'], ['zestawy', 'zestaw'], ['materialy', 'materiał']]);

const uciete = (t: string): string => (t.length > KROTKO ? `${t.slice(0, KROTKO)}…` : t);

export function krotko(v: Json): string {
  if (jestLiczba(v)) return String(v).replace('.', ',');

  if (v === true || v === false) return v ? 'tak' : 'nie';

  return uciete(jestTekstem(v) ? v : JSON.stringify(v) ?? 'brak');
}

const zlozona = (v: Json): boolean => v === null || jestLista(v) || jestPolami(v);

const podpis = (v: Json, i: number): string => (jestPolami(v) && jestTekstem(v.nazwa) && v.nazwa !== '' ? `„${v.nazwa}”` : nazwaElementuListy(v, i));

interface Miejsce {
  w: Json;
  rodzic: string;
  przed: string[];
}

function idz({ w, rodzic, przed }: Miejsce, krok: string): Miejsce {
  if (jestLista(w)) {
    const i = w.findIndex((v, nr) => nazwaElementuListy(v, nr) === krok);

    return { w: w[i], rodzic, przed: [...przed, `${JEDEN_Z.get(rodzic) ?? ''} ${i < 0 ? krok : podpis(w[i], i)}`.trim()] };
  }

  return { w: jestPolami(w) ? w[krok] : undefined, rodzic: krok, przed };
}

const wElemencie = (c: Cel, element: string | undefined, zdanie: string): string => {
  if (element === undefined) return zdanie;
  const { nazwa } = c.pola();

  return `${jestTekstem(nazwa) && nazwa !== '' ? nazwa : element}: ${zdanie}`;
};

export function ustawiono(c: Cel, element: string | undefined, gdzie: string, wartosc: Json): string {
  const kroki = krokiSciezki(gdzie);
  const ostatni = kroki.at(-1)!;
  const { w, rodzic, przed } = kroki.slice(0, -1).reduce(idz, { w: c.pola(), rodzic: '', przed: [] });
  const p = pole(rodzic, ostatni);
  const co = [...przed, p?.nazwa ?? ostatni].join(', ');
  const bylo = jestPolami(w) ? w[ostatni] : undefined;
  const jednostka = p?.jednostka ? ` ${p.jednostka}` : '';

  if (wartosc === null) return wElemencie(c, element, `${co}: usunięto`);

  if (zlozona(wartosc)) return wElemencie(c, element, `${co}: zmieniono`);

  return wElemencie(c, element, `${co} ${bylo === undefined || zlozona(bylo) ? '' : `${krotko(bylo)} → `}${krotko(wartosc)}${jednostka}`);
}

export const dodano = (c: Cel, element: string | undefined, rodzaj: string, id: string, dane: PolaJson): string => wElemencie(c, element, `dodano ${(pole('', rodzaj)?.nazwa ?? rodzaj)} ${podpis({ ...dane, id }, 0)}`);

export function usunieto(c: Cel, element: string | undefined, id: string): string {
  const czesc = c.czesci().find((v) => v.id === id);

  return wElemencie(c, element, `usunięto ${czesc ? uciete(czesc.co) : id}`);
}

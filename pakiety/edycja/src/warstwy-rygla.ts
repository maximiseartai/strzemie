import { obciazeniaStropu, OPIS_UZYTKOWANIA, ZAWARTOSC_STROPU, type IdOddzialywania, type Obciazenie, type Strop } from '@strzemie/silnik';
import type { ObciazenieUkladu, Pret, Uklad } from '@strzemie/uklady';
import { konce, nowyId, nowyPrzypadek, pochyly, pret, rola, uporzadkuj } from './uklad.ts';
import { belkaNaCiagu } from './stropy-ramy.ts';
import { przyjmujeSily } from './wymuszenia.ts';

type Liniowe = Extract<ObciazenieUkladu, { rodzaj: 'liniowe' }>;

type LinioweBelki = Extract<Obciazenie, { rodzaj: 'liniowe' }>;

export type ZeStropu = Liniowe & { zeStropu: NonNullable<Liniowe['zeStropu']> };

type ZObciazeniami = Pick<Uklad, 'obciazenia'>;

const zeStropem = (u: ZObciazeniami): ZeStropu[] => u.obciazenia.filter(jestZeStropu);

export const stropyWUkladzie = (u: ZObciazeniami): Strop[] => [...new Map(zeStropem(u).map(({ zeStropu: { strop } }) => [strop.id, strop])).values()];

const jestZeStropu = (o: ObciazenieUkladu): o is ZeStropu => o.rodzaj === 'liniowe' && o.zeStropu !== undefined;

export const stropObciazeniaRamy = (o: ObciazenieUkladu): Strop | null => (jestZeStropu(o) ? o.zeStropu.strop : null);

export const obciazeniaStropuRamy = (u: ZObciazeniami, id: string): ZeStropu[] => zeStropem(u).filter((o) => o.zeStropu.strop.id === id);

const NAZWA_CZESCI = { stale: 'stałe', zmienne: 'użytkowe' } as const satisfies Record<ZeStropu['zeStropu']['czesc'], string>;

export const czescStropuSlowem = (o: ObciazenieUkladu): string | null => (jestZeStropu(o) ? NAZWA_CZESCI[o.zeStropu.czesc] : null);

export const nazwaZeStropu = (o: ObciazenieUkladu): string | null => (jestZeStropu(o) ? `${o.zeStropu.strop.nazwa}, ${NAZWA_CZESCI[o.zeStropu.czesc]}` : null);

type Ciag = readonly string[];

const klucz = (ciag: Ciag): string => ciag.join('\n');

export const ciagiPodStropem = (u: ZObciazeniami, id: string): Ciag[] => [...new Map(obciazeniaStropuRamy(u, id).map((o) => [klucz(o.prety), o.prety])).values()];

export const ryglePodStropem = (u: ZObciazeniami, id: string): string[] => [...new Set(ciagiPodStropem(u, id).flat())];

type Schemat = { u: Uklad; id: string };

function schematDla(u: Uklad, dzialanie: IdOddzialywania, stare: readonly ZeStropu[]): Schemat {
  const pasujace = u.przypadki.filter((p) => p.dzialanie === dzialanie && !p.ciezarWlasny && !p.obustronny && przyjmujeSily(u, p));
  const wybrany = pasujace.find((p) => stare.some((o) => o.przypadek === p.id)) ?? pasujace[0];

  return wybrany ? { u, id: wybrany.id } : nowyPrzypadek(u, dzialanie);
}

const jakNaBelce = ({ nazwa = '', mimosrod = 0, ...o }: ZeStropu): LinioweBelki => ({ ...o, nazwa, mimosrod, dzialanie: 'G' });

const nicNieStoi = ({ q, scianki }: Strop): boolean => q + scianki === 0;

function naCiagu(u: Uklad, ciag: Ciag, strop: Strop, stare: readonly ZeStropu[], schematy: { stale: string; zmienne: string }): Liniowe[] {
  const tutaj = stare.filter((o) => klucz(o.prety) === klucz(ciag));
  const naRzut = ciag.some((id) => pochyly(u, pret(u, id)));

  return obciazeniaStropu(strop, belkaNaCiagu(u, ciag), tutaj.map(jakNaBelce)).flatMap(({ x1, x2, q1, q2, nazwa, poziom, mimosrod, zeStropu }): Liniowe[] => {
    const { czesc } = zeStropu!;

    if (czesc === 'zmienne' && nicNieStoi(strop)) return [];

    return [{
      id: '', nazwa, rodzaj: 'liniowe', prety: [...ciag], przypadek: schematy[czesc], x1, x2, q1, q2, zeStropu, ...(poziom && { poziom }), ...(mimosrod !== 0 && { mimosrod }), ...(naRzut && czesc === 'zmienne' && { naRzut }),
    }];
  });
}

function zIdentyfikatorami(nowe: readonly Liniowe[], stare: readonly ZeStropu[], reszta: readonly ObciazenieUkladu[]): Liniowe[] {
  const skad = (o: Liniowe): string => `${o.zeStropu!.czesc}\n${klucz(o.prety)}`;
  const wolne = Map.groupBy(stare, skad);
  const wynik: Liniowe[] = [];

  for (const o of nowe) {
    const poprzednie = wolne.get(skad(o))?.shift();

    wynik.push({ ...o, id: poprzednie?.id ?? nowyId([...reszta, ...stare, ...wynik], 'q') });
  }

  return wynik;
}

export function ulozStrop(u0: Uklad, strop: Strop, ciagi: readonly Ciag[] = ciagiPodStropem(u0, strop.id)): Uklad {
  const stare = obciazeniaStropuRamy(u0, strop.id);
  const stale = schematDla(u0, 'G', stare);
  const { u, id: zmienne } = nicNieStoi(strop) ? { u: stale.u, id: '' } : schematDla(stale.u, OPIS_UZYTKOWANIA[strop.uzytkowanie].dzialanie, stare);
  const reszta = u.obciazenia.filter((o) => stropObciazeniaRamy(o)?.id !== strop.id);
  const nowe = new Map(zIdentyfikatorami(ciagi.flatMap((ciag) => naCiagu(u, ciag, strop, stare, { stale: stale.id, zmienne })), stare, reszta).map((o) => [o.id, o]));
  const dolozone = [...nowe.values()].filter((o) => !stare.some((s) => s.id === o.id));
  const ostatnie = stare.at(-1) ?? u.obciazenia.at(-1);

  const naMiejscu = u.obciazenia.flatMap((o): ObciazenieUkladu[] => {
    const swoje = stropObciazeniaRamy(o)?.id === strop.id ? nowe.get(o.id) : o;

    return [...(swoje ? [swoje] : []), ...(o === ostatnie ? dolozone : [])];
  });

  return uporzadkuj({ ...u, obciazenia: ostatnie ? naMiejscu : dolozone });
}

export function razemZeStropem(u: Uklad, id: string): string[] {
  const o = u.obciazenia.find((q) => q.id === id);
  const strop = o && stropObciazeniaRamy(o);

  return strop ? obciazeniaStropuRamy(u, strop.id).map((q) => q.id) : [id];
}

const SZEROKOSC_ZBIERANIA_M = 5;

export const jestPodDachem = (u: Uklad, { od, do: dokad }: Pret): boolean => !u.prety.some((q) => {
  if (rola(u, q) !== 'slup') return false;
  const [a, b] = konce(u, q);

  return [od, dokad].includes(a.y < b.y ? a.id : b.id);
});

export function dodajStropRamie(u: Uklad, rygle: readonly string[]): Schemat {
  const dach = rygle.every((id) => jestPodDachem(u, pret(u, id)));
  const stropy = stropyWUkladzie(u);
  const podstawa = dach ? 'Dach' : 'Strop';
  const ile = stropy.filter((s) => s.nazwa.startsWith(podstawa)).length;
  const strop: Strop = { id: nowyId(stropy, 'strop'), nazwa: ile === 0 ? podstawa : `${podstawa} ${ile + 1}`, ...ZAWARTOSC_STROPU[dach ? 'dach' : 'mieszkanie'], rozklad: { rodzaj: 'pasmo', szerokosc: SZEROKOSC_ZBIERANIA_M } };
  const gotowy = ulozStrop(u, strop, rygle.map((id) => [id]));

  return { u: gotowy, id: obciazeniaStropuRamy(gotowy, strop.id)[0]!.id };
}

const WYSOKOSC_TA_SAMA_M = 0.01;

const wysokosc = (u: Uklad, id: string): number => konce(u, pret(u, id)).reduce((s, w) => s + w.y / 2, 0);

export function pozostaleRygleNaPoziomie(u: Uklad, rygle: readonly string[]): string[] {
  const poziomy = rygle.map((id) => wysokosc(u, id));

  return u.prety.filter((p) => rola(u, p) === 'rygiel' && !rygle.includes(p.id) && poziomy.some((y) => Math.abs(y - wysokosc(u, p.id)) < WYSOKOSC_TA_SAMA_M)).map((p) => p.id);
}

const RESZTA = 1e-6;

export function stropZgodny(u: Uklad, strop: Strop): boolean {
  const policzone = new Map(obciazeniaStropuRamy(ulozStrop(u, strop), strop.id).map((o) => [o.id, o]));
  const stoi = obciazeniaStropuRamy(u, strop.id);

  return policzone.size === stoi.length && stoi.every((o) => {
    const q = policzone.get(o.id);

    return q !== undefined && (['x1', 'x2', 'q1', 'q2'] as const).every((k) => Math.abs(o[k] - q[k]) < RESZTA);
  });
}

const zalezyOdRozpietosci = ({ rozklad, redukcja }: Strop): boolean => rozklad.rodzaj === 'krzyzowo' || redukcja === true;

export function przeliczStropyRamy(po: Uklad, przed: Uklad): Uklad {
  if (po.wezly === przed.wezly) return po;

  return stropyWUkladzie(po).filter(zalezyOdRozpietosci).reduce((u, s) => (stropZgodny(przed, s) && !stropZgodny(u, s) ? ulozStrop(u, s) : u), po);
}

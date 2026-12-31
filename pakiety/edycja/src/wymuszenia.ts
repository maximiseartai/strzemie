import { zapisKrotko } from '@strzemie/silnik/zapis';
import type { ObciazenieUkladu, Pret, PrzypadekUkladu, Uklad } from '@strzemie/uklady';
import { jestSchematemOsiadan, type Dodane } from './osiadanie.ts';
import { jestPionowy, konce, nowyId, pret, uporzadkuj, zPrzypadkiem } from './uklad.ts';

export type Temperatura = Extract<ObciazenieUkladu, { rodzaj: 'temperatura' }>;

type NiepusteId = readonly [string, ...string[]];

const NA_START_STOPNI = 20;

type ZObciazeniami = Pick<Uklad, 'obciazenia'>;

export const przyjmujeSily = (u: ZObciazeniami, p: PrzypadekUkladu): boolean => p.dzialanie !== 'temperatura' && !jestSchematemOsiadan(u, p);

export const zWlasnymSchematem = (o: ObciazenieUkladu): boolean => o.rodzaj === 'temperatura' || o.rodzaj === 'osiadanie';

export function naTenSchemat(u: ZObciazeniami, o: ObciazenieUkladu, p: PrzypadekUkladu): boolean {
  if (p.ciezarWlasny) return false;

  if (o.rodzaj === 'temperatura') return p.dzialanie === 'temperatura';

  return o.rodzaj === 'osiadanie' ? jestSchematemOsiadan(u, p) : przyjmujeSily(u, p);
}

export const rozszerzaSie = (u: Uklad): boolean => u.ruchy === undefined || u.ruchy.includes('x');

export const zginaSie = (p: Pret): boolean => p.praca === undefined;

const naTemperature = (u: Uklad, schemat: string | undefined): Dodane =>
  u.przypadki.some((p) => p.id === schemat && p.dzialanie === 'temperatura') ? { u, id: schemat! } : zPrzypadkiem(u, 'temperatura');

const teSame = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((id) => b.includes(id));

export function dodajTemperature(u0: Uklad, prety: NiepusteId, schemat?: string): Dodane {
  const { u, id: przypadek } = naTemperature(u0, schemat);
  const tuGrzeje = (o: ObciazenieUkladu): o is Temperatura => o.rodzaj === 'temperatura' && o.przypadek === przypadek;
  const wSchemacie = u.obciazenia.filter(tuGrzeje);
  const gotowa = wSchemacie.find((o) => teSame(o.prety, prety));

  if (gotowa) return { u, id: gotowa.id };

  const dotad = wSchemacie.find((o) => o.prety.includes(prety[0]));
  const id = nowyId(u.obciazenia, 't');
  const naStart = rozszerzaSie(u) ? { roznica: 0, rownomierna: NA_START_STOPNI } : { roznica: NA_START_STOPNI };
  const nowa: Temperatura = { ...naStart, ...dotad, id, przypadek, rodzaj: 'temperatura', prety: [...prety] };

  const reszta = u.obciazenia.flatMap((o): ObciazenieUkladu[] => {
    if (!tuGrzeje(o)) return [o];
    const zostaja = o.prety.filter((p) => !prety.includes(p));

    return zostaja.length === 0 ? [] : [{ ...o, prety: zostaja }];
  });

  return { u: uporzadkuj({ ...u, obciazenia: [...reszta, nowa] }), id };
}

export const ogrzejWszystkie = (u: Uklad, schemat: string): Dodane => dodajTemperature(u, u.prety.map((p) => p.id) as [string, ...string[]], schemat);

export interface PoTemperaturze {
  gora: number;
  dol: number;
}

export const poStronach = ({ roznica, rownomierna = 0 }: Temperatura): PoTemperaturze => ({ gora: rownomierna + roznica / 2, dol: rownomierna - roznica / 2 });

const DOKLADNOSC_STOPNI = 1;

export const stopnie = (v: number): string => `${v > 0 ? '+' : ''}${zapisKrotko(v, DOKLADNOSC_STOPNI)}\u202f°C`;

export function slowemTemperatura(o: Temperatura): string {
  const { gora, dol } = poStronach(o);

  return gora === dol ? stopnie(gora) : `${stopnie(gora)} i ${stopnie(dol)}`;
}

export const cieplejszaStrona = (u: Uklad, { prety }: Temperatura): 'lewa' | 'gora' => (prety.every((id) => jestPionowy(...konce(u, pret(u, id)))) ? 'lewa' : 'gora');

export const saSlupy = (u: Uklad, { prety }: Temperatura): boolean => prety.some((id) => jestPionowy(...konce(u, pret(u, id))));

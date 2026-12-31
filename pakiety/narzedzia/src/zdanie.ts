import type { Uwaga } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { z } from 'zod';

const NAJDLUZSZA_NAZWA = 60;

const NAJDLUZSZY_CYTAT = 700;

const NAJWIECEJ_ID = 60;

const ZWYKLE_ID = /^[\p{L}\p{N}_.-]{1,40}$/u;

const zZdania = z.string().brand<'zdanie'>();

export type Zdanie = z.output<typeof zZdania>;

const zNicSieNieStalo = z.string().brand<'zdanie'>().brand<'nic się nie stało'>();

export type NicSieNieStalo = z.output<typeof zNicSieNieStalo>;

const zNieWiadomo = z.string().brand<'zdanie'>().brand<'nie wiadomo'>();

export type NieWiadomo = z.output<typeof zNieWiadomo>;

type Stale<T extends string> = Partial<Record<T, 1>> extends Record<T, 1 | undefined> ? never : T;

type Wstawka<T> = T extends number | Zdanie ? T : T extends string ? Stale<T> : never;

const MIEJSCA = 4;

const naTekst = (v: number | string | undefined): string => (Number.isFinite(v) ? zapisKrotko(Number(v), MIEJSCA) : String(v ?? ''));

type Wstawki<T extends readonly (number | string)[]> = { readonly [K in keyof T]: Wstawka<T[K]> };

const zloz = (stale: TemplateStringsArray, wstawki: readonly (number | string)[]): string => stale.reduce((calosc, czesc, i) => `${calosc}${naTekst(wstawki[i - 1])}${czesc}`);

export const zdanie = <const T extends readonly (number | string)[]>(stale: TemplateStringsArray, ...wstawki: Wstawki<T>): Zdanie => zZdania.parse(zloz(stale, wstawki));

export const nic = <const T extends readonly (number | string)[]>(stale: TemplateStringsArray, ...wstawki: Wstawki<T>): NicSieNieStalo => zNicSieNieStalo.parse(zloz(stale, wstawki));

export const nieWiadomo = <T extends Zdanie>(coSieStalo: T extends NicSieNieStalo ? never : T): NieWiadomo => zNieWiadomo.parse(`${coSieStalo} Wywołaj stan i sprawdź.`);

const bezCudzyslowow = (tekst: string, limit: number): string => {
  const wJednymWierszu = tekst.replaceAll(/[„”“"«»]/gu, '’').replaceAll(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ');

  return wJednymWierszu.length > limit ? `${wJednymWierszu.slice(0, limit)}…` : wJednymWierszu;
};

export const cudze = (tekst: string | undefined): Zdanie => zZdania.parse(`„${bezCudzyslowow(tekst ?? '', NAJDLUZSZA_NAZWA)}”`);

export const cytat = (tekst: string): Zdanie => zZdania.parse(`„${bezCudzyslowow(tekst, NAJDLUZSZY_CYTAT)}”`);

export const zUwag = (uwagi: readonly Pick<Uwaga, 'tresc'>[]): Zdanie => cytat(uwagi.map((u) => u.tresc).join(' '));

export function idy(lista: readonly string[]): Zdanie {
  const pokazane = lista.slice(0, NAJWIECEJ_ID).map((id) => (ZWYKLE_ID.test(id) ? id : cudze(id)));

  return zZdania.parse(pokazane.length === 0 ? 'żadne' : `${pokazane.join(', ')}${lista.length > NAJWIECEJ_ID ? ` i ${lista.length - NAJWIECEJ_ID} więcej` : ''}`);
}

const ADRES = /^(?:https?|strzemie):\/\/[\w.:[\]-]+$/u;

export const adresStrony = (adres: string): Zdanie => (ADRES.test(adres) ? zZdania.parse(adres) : cudze(adres));

export const razem = (...zdania: readonly (Zdanie | null)[]): Zdanie => zZdania.parse(zdania.filter((q) => q !== null).join(' '));

export { zNicSieNieStalo, zNieWiadomo, zZdania };

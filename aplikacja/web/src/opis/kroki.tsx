import type { ReactNode } from 'react';
import { decydujacy, type Krok, type Sprawdzenie } from '@strzemie/silnik';
import { czesciWarunku, KrokSladu } from '../notka/Zalacznik.tsx';
import { TekstNaKartce } from '../notka/TekstNaKartce.tsx';
import css from './opis.module.css';

export interface RozdzialKrokow<Id extends string = string> {
  id: Id;
  tytul: string;
  uwaga: string | null;
  czesci: readonly { nazwa: string; kroki: readonly Krok[] }[];
}

const SKRAJNA_SILA = /^\w (max|min)\b/;
export const zMalej = (t: string): string => (SKRAJNA_SILA.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));

export type BezPowtorzen = (kroki: readonly Krok[]) => Krok[];

export function bezPowtorzen(): BezPowtorzen {
  const byly = new Set<string>();
  return (kroki) => kroki.filter((k, i) => {
    const klucz = `${k.symbol}|${k.podstawienie}|${k.wynik}`;
    const nowy = !byly.has(klucz);
    byly.add(klucz);
    return nowy || i === kroki.length - 1;
  });
}

export const krokiZNaglowkiem = (klucz: string, naglowek: ReactNode, [pierwszy, ...reszta]: readonly Krok[]): ReactNode[] => [
  <div key={klucz} className={css.poczatekKrokow}>{naglowek}{pierwszy ? <KrokSladu k={pierwszy} /> : null}</div>,
  ...reszta.map((k, i) => <KrokSladu key={`${klucz}-${i}`} k={k} />),
];

function krokiRozdzialu({ id, tytul, uwaga, czesci }: RozdzialKrokow, nowe: BezPowtorzen): ReactNode[] {
  const zKrokami = czesci.filter((c) => c.kroki.length > 0).map((c) => ({ ...c, kroki: nowe(c.kroki) }));
  const zdanie = uwaga ? <p><TekstNaKartce>{uwaga}</TekstNaKartce></p> : null;
  if (zKrokami.length === 0) return zdanie ? [<div key={id}><h3>{tytul}</h3>{zdanie}</div>] : [];
  return zKrokami.flatMap((c, i) => krokiZNaglowkiem(`${id}-${i}`, <><h3>{zKrokami.length > 1 ? `${tytul}: ${zMalej(c.nazwa)}` : tytul}</h3>{i === 0 ? zdanie : null}</>, c.kroki));
}

export function krokiDzialu<Id extends string, Dzial extends string>(wszystkie: readonly RozdzialKrokow<Id>[], gdzie: Readonly<Partial<Record<Id, Dzial>>>, dzial: Dzial, nowe: BezPowtorzen): ReactNode[] {
  return wszystkie.flatMap((r) => (gdzie[r.id] === dzial ? krokiRozdzialu(r, nowe) : []));
}

export const krokiWarunkow = (warunki: readonly Sprawdzenie[], kroki: (id: string) => readonly Krok[], nowe: BezPowtorzen): ReactNode[] =>
  warunki.flatMap((s) => { const lista = kroki(s.id); return lista.length > 0 ? czesciWarunku(s, nowe(lista), <h3>{s.nazwa}</h3>) : []; });

export interface RachunekWarunku {
  readonly kroki: readonly Krok[];
  readonly dlaCzego?: string | undefined;
}

export function krokiDecydujacego(sprawdzenia: readonly Sprawdzenie[], rachunek: (id: string) => RachunekWarunku | null, nowe: BezPowtorzen): ReactNode[] {
  const s = decydujacy(sprawdzenia);
  const r = s && rachunek(s.id);

  if (!s || !r || s.wytezenie === 0 || r.kroki.length === 0) return [];

  return czesciWarunku(s, nowe(r.kroki), <><h3>Decyduje: {zMalej(s.nazwa)}</h3>{r.dlaCzego ? <p>{r.dlaCzego}.</p> : null}</>);
}

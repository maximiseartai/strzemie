import { RODZAJE_PODPOR, type Projekt, type Sprawdzenie } from '@strzemie/silnik';

import { dobierzStrop, policzSily, przelicz, silySztuki, stanElementu, type Element, type PoliczonyStrop, type Slup, type Stopa, type Teczka } from '../src/index.ts';

import { belka, wroclaw, zmienElement } from './pomoc.ts';

const przeliczone = new WeakMap<Teczka, PoliczonyStrop>();

export function przeliczony(t: Teczka): PoliczonyStrop {
  const p = przeliczone.get(t) ?? przelicz(t);

  przeliczone.set(t, p);

  return p;
}

let wroclawZDobranymiPretami: Teczka | undefined;

export const dobranyWroclaw = (): Teczka => (wroclawZDobranymiPretami ??= dobierzStrop(wroclaw(), 'prety'));

export const jaki = <R extends Element['rodzaj']>(t: Teczka, id: string, _rodzaj: R): Extract<Element, { rodzaj: R }> => t.elementy.find((e): e is Extract<Element, { rodzaj: R }> => e.id === id)!;

export const zeSlupem = (t: Teczka, zmiany: Partial<Slup>): Teczka => zmienElement(t, 'slup', (e) => (e.rodzaj === 'slup' ? { ...e, slup: { ...e.slup, ...zmiany } } : e));

export const zeStopa = (t: Teczka, zmiany: Partial<Stopa>): Teczka => zmienElement(t, 'stopa', (e) => (e.rodzaj === 'stopa' ? { ...e, stopa: { ...e.stopa, ...zmiany } } : e));

export const sztuka = (t: Teczka, id: 'slup' | 'stopa', nr = 0): NonNullable<ReturnType<typeof silySztuki>> => silySztuki(policzSily(t), id, nr)!;

export function stany(t: Teczka): Record<string, string> {
  const { sily, sprawdzone } = przeliczony(t);

  return Object.fromEntries(t.elementy.map((e) => [e.id, stanElementu(t, sily, sprawdzone, e.id).stan]));
}

export function wytezenie(t: Teczka, id: string): number {
  const w = przeliczony(t).sprawdzone.get(id)!;

  return w.wersje[w.miarodajny]!.wytezenie;
}

function podciagUtwierdzonyWSlupie(): Projekt {
  const p = belka('Podciąg', [4.5, 9], { ksztalt: 'prostokat', b: 350, h: 650 });

  const podpory = p.belka.podpory.map((q) => (q.id === 'B' ? { ...q, wiezy: { ...RODZAJE_PODPOR.utwierdzenieSprezyste.wiezy } } : q));

  return { ...p, belka: { ...p.belka, podpory } };
}

export const zMomentem = zmienElement(wroclaw(), 'podciag', (e) => (e.rodzaj === 'belka' ? { ...e, projekt: podciagUtwierdzonyWSlupie() } : e));

interface SprawdzonyPodciag {
  readonly projekt: Projekt;
  readonly podwieszenie: Sprawdzenie | null;
}

export function podciag(t: Teczka): SprawdzonyPodciag {
  const w = przeliczony(t).sprawdzone.get('podciag')!;

  if (w.rodzaj !== 'belka') {
    throw new Error('to nie podciąg');
  }

  const { projekt, wynik } = w.wersje[w.miarodajny]!;

  return { projekt, podwieszenie: wynik.ok ? wynik.analiza.sprawdzenia.find((s) => s.id === 'podwieszenie')! : null };
}

export const strzemionaPodciagu = (t: Teczka): Projekt['zbrojenie']['strzemiona'] => jaki(t, 'podciag', 'belka').projekt.zbrojenie.strzemiona;

export const poZapisie = (t: Teczka): Teczka => JSON.parse(JSON.stringify(t));

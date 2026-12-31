import type { Proba, Projekt } from '@strzemie/silnik';

import { jestRuchem, type Badanie, type BrakRuchu } from './liczydlo.ts';
import { KROTKIE_DOJSCIE, utworzPokaz, type Pokaz } from './pokaz.ts';

type PoczatekFilmu = 'dokladaCiezar' | 'tuzPrzedPeknieciem' | 'poWszystkim';

interface Pekajaca {
  readonly proba: Proba;
  readonly podWlasnymCiezarem: boolean;
}

interface PoPytaniu extends Pekajaca {
  readonly wybor: number | null;
  readonly filmOd: PoczatekFilmu;
}

export type CoWiadomo =
  | { readonly stan: 'liczy'; readonly niesieWedlugPomiaru: Projekt | null }
  | { readonly stan: 'bezOceny'; readonly proba: Proba | null }
  | { readonly stan: 'nieudana' }
  | { readonly stan: 'niesie'; readonly proba: Proba }
  | (Pekajaca & { readonly stan: 'pytanie'; readonly x: number | null })
  | (PoPytaniu & { readonly stan: 'czekaNaFilm' })
  | (PoPytaniu & { readonly stan: 'film'; readonly pokaz: Pokaz })
  | (PoPytaniu & { readonly stan: 'bezFilmu'; readonly dlaczego: BrakRuchu });

type Poprzednia = 'otwarto' | 'niosla' | 'pekala';

export interface Zapis {
  readonly belka: Projekt;
  readonly sesja: number;
  readonly poprzednia: Poprzednia;
  readonly ruch: Badanie['ruch'];
  readonly wiadomo: CoWiadomo;
}

export interface NaEkranie {
  readonly projekt: Projekt;
  readonly sesja: number;
  readonly gest: string | null;
}

export interface Okolicznosci {
  readonly wolnoPytac: boolean;
  readonly bezRuchu: () => boolean;
  readonly probaRozstrzyga: () => boolean;
}

export const NIC_NIE_WIADOMO: CoWiadomo = { stan: 'liczy', niesieWedlugPomiaru: null };

const CHWILA_PO_PYTANIU_S = -0.3;

export const nowoOtwarta = ({ projekt, sesja }: Pick<NaEkranie, 'projekt' | 'sesja'>): Zapis => ({ belka: projekt, sesja, poprzednia: 'otwarto', ruch: null, wiadomo: NIC_NIE_WIADOMO });

function jakaByla({ poprzednia, wiadomo }: Zapis): Poprzednia {
  switch (wiadomo.stan) {
    case 'liczy':
    case 'nieudana': return poprzednia === 'otwarto' ? 'niosla' : poprzednia;
    case 'bezOceny':
    case 'niesie': return 'niosla';
    case 'pytanie':
    case 'czekaNaFilm':
    case 'film':
    case 'bezFilmu': return 'pekala';
  }
}

const pomiarNiesie = ({ belka, wiadomo }: Zapis): Projekt | null => (wiadomo.stan === 'niesie' ? belka : wiadomo.stan === 'liczy' ? wiadomo.niesieWedlugPomiaru : null);

export function poZmianie(z: Zapis, { projekt, sesja, gest }: NaEkranie): Zapis {
  if (sesja !== z.sesja) return nowoOtwarta({ projekt, sesja });
  const pomiar = pomiarNiesie(z);

  return { belka: projekt, sesja, poprzednia: jakaByla(z), ruch: null, wiadomo: { stan: 'liczy', niesieWedlugPomiaru: gest !== null || pomiar === projekt ? pomiar : null } };
}

export const poPomiarze = (z: Zapis, { projekt, niesie }: { readonly projekt: Projekt; readonly niesie: boolean }): Zapis =>
  (z.wiadomo.stan === 'liczy' ? { ...z, wiadomo: { stan: 'liczy', niesieWedlugPomiaru: niesie ? projekt : null } } : z);

function ocen({ poprzednia }: Zapis, { proba, powod, ruch }: Badanie, { wolnoPytac, probaRozstrzyga }: Okolicznosci): CoWiadomo {
  if (!proba && ruch === 'awaria') return { stan: 'nieudana' };

  if (!proba || !probaRozstrzyga()) return { stan: 'bezOceny', proba };

  if (proba.mnoznikGraniczny > 1) return { stan: 'niesie', proba };
  const pekajaca: Pekajaca = { proba, podWlasnymCiezarem: powod !== null };
  const naOczach = poprzednia === 'niosla';

  return naOczach && wolnoPytac ? { ...pekajaca, stan: 'pytanie', x: null } : { ...pekajaca, stan: 'czekaNaFilm', wybor: null, filmOd: naOczach ? 'dokladaCiezar' : 'poWszystkim' };
}

function wlacz(pokaz: Pokaz, od: PoczatekFilmu): Pokaz {
  if (od === 'poWszystkim') pokaz.ustaw(pokaz.przebieg.czas);
  else {
    pokaz.ustaw(od === 'tuzPrzedPeknieciem' ? CHWILA_PO_PYTANIU_S : -Infinity);
    pokaz.graj();
  }

  return pokaz;
}

function zFilmem(z: Zapis, { bezRuchu }: Pick<Okolicznosci, 'bezRuchu'>): Zapis {
  const { ruch, wiadomo } = z;

  if (wiadomo.stan !== 'czekaNaFilm' && wiadomo.stan !== 'bezFilmu') return z;
  const { proba, podWlasnymCiezarem, wybor, filmOd } = wiadomo;
  const wspolne: PoPytaniu = { proba, podWlasnymCiezarem, wybor, filmOd };

  if (ruch === null) return { ...z, wiadomo: { ...wspolne, stan: 'czekaNaFilm' } };

  if (!jestRuchem(ruch)) return { ...z, wiadomo: { ...wspolne, stan: 'bezFilmu', dlaczego: ruch } };
  const pokaz = utworzPokaz({ proba, ...ruch }, KROTKIE_DOJSCIE, podWlasnymCiezarem);

  return { ...z, wiadomo: { ...wspolne, stan: 'film', pokaz: wlacz(pokaz, bezRuchu() ? 'poWszystkim' : filmOd) } };
}

export function poBadaniu(z: Zapis, badanie: Badanie, okolicznosci: Okolicznosci): Zapis {
  const nieoceniona = z.wiadomo.stan === 'liczy' || z.wiadomo.stan === 'nieudana' || z.wiadomo.stan === 'bezOceny';
  const wiadomo = nieoceniona ? ocen(z, badanie, okolicznosci) : z.wiadomo;

  return zFilmem({ ...z, wiadomo, ruch: jestRuchem(z.ruch) ? z.ruch : badanie.ruch }, okolicznosci);
}

export const poWskazaniu = (z: Zapis, x: number): Zapis => (z.wiadomo.stan === 'pytanie' ? { ...z, wiadomo: { ...z.wiadomo, x } } : z);

export function poPytaniu(z: Zapis, dalej: Pick<PoPytaniu, 'wybor' | 'filmOd'>, okolicznosci: Pick<Okolicznosci, 'bezRuchu'>): Zapis {
  if (z.wiadomo.stan !== 'pytanie') return z;
  const { proba, podWlasnymCiezarem } = z.wiadomo;

  return zFilmem({ ...z, wiadomo: { stan: 'czekaNaFilm', proba, podWlasnymCiezarem, ...dalej } }, okolicznosci);
}

export const moznaZgadywac = (w: CoWiadomo): boolean => w.stan === 'film' && w.wybor === null;

export function pytajJeszczeRaz(z: Zapis): Zapis {
  if (z.wiadomo.stan !== 'film' || !moznaZgadywac(z.wiadomo)) return z;
  const { proba, podWlasnymCiezarem } = z.wiadomo;

  return { ...z, wiadomo: { stan: 'pytanie', proba, podWlasnymCiezarem, x: null } };
}

export const mowiZeNiesie = (w: CoWiadomo): boolean => w.stan === 'niesie' || (w.stan === 'liczy' && w.niesieWedlugPomiaru !== null);

export const probaTej = (w: CoWiadomo): Proba | null => (w.stan === 'liczy' || w.stan === 'nieudana' ? null : w.proba);

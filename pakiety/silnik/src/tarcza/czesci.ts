import { kolejnePary } from '../krotki.ts';
import type { Model } from '../model.ts';
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { poleScinaneWBok, poleScinaneWPionie } from '../przekroj/pole-scinane.ts';
import { zamocowana } from '../podpory.ts';
import type { Projekt } from '../schemat.ts';
import { podzialZginania, type Podzial, type Przeslo } from '../statyka/uklad.ts';
import { BELKA_OD } from './ramie.ts';

const POISSON_BETONU = 0.2;

const W_JEDNYM_MIEJSCU_M = 1e-6;

export interface CzescBelkiMiedzyPodporami {
  readonly przeslo: Przeslo;
  readonly nr: number;
  readonly od: number;
  readonly do: number;
  readonly L: number;
  readonly naPrzeslo: number;
}

const maSile = ({ obciazenia }: Pick<Projekt, 'obciazenia'>, od: number, dokad: number): boolean => obciazenia.some((o) =>
  (o.rodzaj === 'sila' && o.x >= od && o.x <= dokad) || (o.rodzaj === 'pojazd' && (o.przejazd || o.osie.some(({ dx }) => o.x + dx >= od && o.x + dx <= dokad))));

export function czesciBelki({ x, projekt }: Pick<Model, 'x' | 'projekt'>, { przesla }: Pick<Podzial, 'przesla'>): CzescBelkiMiedzyPodporami[] {
  const utwierdzone = projekt.belka.podpory.some(zamocowana);

  return przesla.flatMap((przeslo, nr): CzescBelkiMiedzyPodporami[] => {
    const [od, dokad] = [x[przeslo.od] ?? 0, x[przeslo.do] ?? 0];
    const wolna = przeslo.rodzaj !== 'przeslo';

    if (wolna && !przeslo.prowadzony && !utwierdzone && !maSile(projekt, od, dokad)) return [];
    const L = 1000 * przeslo.dlugosc;

    return [{ przeslo, nr, od, do: dokad, L, naPrzeslo: (wolna ? 2 : 1) * L }];
  });
}

export const krotkieCzesciBelki = (model: Pick<Model, 'x' | 'projekt' | 'geometria'>, podzial: Pick<Podzial, 'przesla'>): CzescBelkiMiedzyPodporami[] =>
  czesciBelki(model, podzial).filter(({ naPrzeslo }) => naPrzeslo < BELKA_OD * model.geometria.h);

function mozeBycKrotka({ geometria: { h }, projekt: { belka } }: Model): boolean {
  const lyzwy = (belka.przeguby ?? []).filter((g) => g.zwalnia.pion);
  const osie = [0, ...[...belka.podpory, ...lyzwy].map(({ x }) => x), belka.dlugosc].toSorted((a, b) => a - b);

  return kolejnePary(osie).some(([od, dokad]) => dokad - od > W_JEDNYM_MIEJSCU_M && 1000 * (dokad - od) < BELKA_OD * h);
}

function szukajKrotkich(model: Model): readonly CzescBelkiMiedzyPodporami[] {
  if (!mozeBycKrotka(model)) return [];
  const podzial = podzialZginania(model);

  return podzial.ok ? krotkieCzesciBelki(model, podzial.wartosc) : [];
}

const krotkieModeli = new WeakMap<Model, readonly CzescBelkiMiedzyPodporami[]>();

export function krotkieCzesciModelu(model: Model): readonly CzescBelkiMiedzyPodporami[] {
  const krotkie = krotkieModeli.get(model) ?? szukajKrotkich(model);
  krotkieModeli.set(model, krotkie);

  return krotkie;
}

export function wszystkieCzesciModelu(model: Model): CzescBelkiMiedzyPodporami[] {
  const podzial = podzialZginania(model);

  return podzial.ok ? czesciBelki(model, podzial.wartosc) : [];
}

export const uginaSieOdScinania = (model: Model): boolean => model.geometria.D === 0 && krotkieCzesciModelu(model).length > 0;

export function podatnoscNaScinanie(model: Model, plaszczyzna: Plaszczyzna = 'pion'): number {
  if (!uginaSieOdScinania(model)) return 0;
  const pole = plaszczyzna === 'pion' ? poleScinaneWPionie(model.geometria) : poleScinaneWBok(model.geometria);

  return (2000 * (1 + POISSON_BETONU)) / (model.beton.Ecm * pole);
}

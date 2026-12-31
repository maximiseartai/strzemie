import { KLASY_BETONU, Liczba, liczbyW, poruszone, taSama, Wybor, zmienPole, type Projekt, type Przypadek, type ZrodlaRamy, type ZrodloLiczby } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

export interface RygielZSilami {
  readonly projekt: Projekt;
  readonly przypadki: readonly Przypadek[];
}

interface Proba<T> {
  readonly zrodla: readonly ZrodloLiczby[];
  readonly inne: readonly (T | null)[];
}

type Policz<T> = (u: Uklad) => T | null;

export interface ZrodlaUkladu<T> {
  readonly coZmienia: (idObciazenia: string | null, wartosc: (policzone: T, teraz: T) => number) => readonly ZrodloLiczby[];
}

const NAJWIECEJ_POJEDYNCZYCH = 80;

const RAZEM = [1, -1].map((znak) => [1, 1.37, 0.71, 1.93, 0.53].map((ile) => 1 + znak * ile * 1e-3));

const niezerowe = (liczby: readonly Liczba[]): readonly Liczba[] => liczby.filter((l) => l.wartosc !== 0);

function zWartoscia(u: Uklad, { pochodzenie }: Liczba, wartosc: number): Uklad {
  return pochodzenie.rodzaj === 'dane' ? zmienPole(u, pochodzenie.sciezka, wartosc) : u;
}

function probyPojedyncze<T>(u: Uklad, liczby: readonly Liczba[], policz: Policz<T>): readonly Proba<T>[] {
  return liczby.map((l) => {
    const pole = l.pochodzenie.rodzaj === 'dane' ? l.pochodzenie.sciezka.at(-1) ?? '' : '';

    return { zrodla: [l], inne: poruszone(pole, l.wartosc).map((nowa) => policz(zWartoscia(u, l, nowa))) };
  });
}

function probyGrup<T>(u: Uklad, grupy: readonly (readonly Liczba[])[], policz: Policz<T>): readonly Proba<T>[] {
  const liczby = grupy.flat();

  if (liczby.length <= NAJWIECEJ_POJEDYNCZYCH) return probyPojedyncze(u, liczby, policz);

  return grupy.flatMap((zrodla) => (zrodla.length === 0 ? [] : [{ zrodla, inne: RAZEM.map((razy) => policz(zrodla.reduce((inny, l, i) => zWartoscia(inny, l, l.wartosc * (razy[i % razy.length] ?? 1)), u))) }]));
}

function probyBetonu<T>(u: Uklad, policz: Policz<T>): readonly Proba<T>[] {
  const dane = Liczba.dane(u).materialy;

  return u.materialy.flatMap((m, nr) => {
    const widok = dane[nr];

    if (m.rodzaj !== 'beton' || widok?.rodzaj !== 'beton') return [];

    return [{ zrodla: [Wybor.zPola(widok, 'beton')], inne: KLASY_BETONU.filter((klasa) => klasa !== m.beton).slice(-1).map((klasa) => policz(zmienPole(u, ['materialy', String(nr), 'beton'], klasa))) }];
  });
}

const bezMiejsca = (o: Uklad['obciazenia'][number]): string => JSON.stringify({ ...o, id: null, ...('prety' in o && { prety: null }) });

function jednakoweObciazenia(u: Uklad, id: string): readonly (readonly Liczba[])[] {
  const dane = Liczba.dane(u).obciazenia;
  const grupy = new Map<string, readonly Liczba[]>();

  for (const [nr, o] of u.obciazenia.entries()) if (o.przypadek === id) grupy.set(bezMiejsca(o), [...(grupy.get(bezMiejsca(o)) ?? []), ...dane.slice(nr, nr + 1).flatMap((widok) => niezerowe(liczbyW(widok)))]);

  return [...grupy.values()];
}

export function zrodlaUkladu<T>(u: Uklad, policz: Policz<T>): ZrodlaUkladu<T> {
  const { wezly, prety, przekroje, materialy, laczniki = [] } = Liczba.dane(u);
  let teraz: T | null = null;
  let wspolne: readonly Proba<T>[] | null = null;
  const odObciazen = new Map<string, readonly Proba<T>[]>();

  const zeWspolnych = () => (wspolne ??= [...probyGrup(u, [liczbyW(wezly), ...przekroje.map(liczbyW), ...materialy.map(liczbyW), liczbyW(prety), liczbyW(laczniki)].map(niezerowe), policz), ...probyBetonu(u, policz)]);

  const zObciazenia = (id: string): readonly Proba<T>[] => {
    const proby = odObciazen.get(id) ?? probyGrup(u, jednakoweObciazenia(u, id), policz);
    odObciazen.set(id, proby);

    return proby;
  };

  return {
    coZmienia: (idObciazenia, wartosc) => {
      const policzone = (teraz ??= policz(u));

      if (!policzone) return [];
      const przed = wartosc(policzone, policzone);
      const zmieniona = (po: T | null): boolean => !po || !taSama(przed, wartosc(po, policzone));
      const proby = [...zeWspolnych(), ...(idObciazenia === null ? u.przypadki.flatMap((p) => zObciazenia(p.id)) : zObciazenia(idObciazenia))];

      return proby.flatMap(({ zrodla, inne }) => (inne.some(zmieniona) ? zrodla : []));
    },
  };
}

export function zrodlaRygla(u: Uklad, policz: Policz<RygielZSilami>): ZrodlaRamy {
  const zrodla = zrodlaUkladu(u, policz);

  return { coZmienia: (id, wartosc) => zrodla.coZmienia(id, (po, teraz) => (po.przypadki.length === teraz.przypadki.length ? wartosc(po.projekt, po.przypadki) : Number.NaN)) };
}

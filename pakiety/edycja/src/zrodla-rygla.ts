import { jestCalkowite, KLASY_BETONU, Liczba, liczbyW, poruszone, taSama, Wybor, zmienPole, type Projekt, type Przypadek, type WartoscWRamie, type ZrodlaRamy, type ZrodloLiczby } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

export interface RygielZSilami {
  readonly projekt: Projekt;
  readonly przypadki: readonly Przypadek[];
}

interface Proba {
  readonly zrodla: readonly ZrodloLiczby[];
  readonly inne: readonly (() => RygielZSilami | null)[];
}

type Policz = (u: Uklad) => RygielZSilami | null;

const NAJWIECEJ_POJEDYNCZYCH = 80;

const RAZEM = [1, -1].map((znak) => [1, 1.37, 0.71, 1.93, 0.53].map((ile) => 1 + znak * ile * 1e-3));

const niezerowe = (liczby: readonly Liczba[]): readonly Liczba[] => liczby.filter((l) => l.wartosc !== 0);

function razNaZawsze(policz: () => RygielZSilami | null): () => RygielZSilami | null {
  let wynik: RygielZSilami | null | undefined;

  return () => (wynik === undefined ? (wynik = policz()) : wynik);
}

function zWartoscia(u: Uklad, { pochodzenie }: Liczba, wartosc: number): Uklad {
  return pochodzenie.rodzaj === 'dane' ? zmienPole(u, pochodzenie.sciezka, wartosc) : u;
}

function probyPojedyncze(u: Uklad, liczby: readonly Liczba[], policz: Policz): readonly Proba[] {
  return liczby.map((l) => {
    const pole = l.pochodzenie.rodzaj === 'dane' ? l.pochodzenie.sciezka.at(-1) ?? '' : '';

    return { zrodla: [l], inne: poruszone(pole, l.wartosc).map((nowa) => razNaZawsze(() => policz(zWartoscia(u, l, nowa)))) };
  });
}

function probyGrup(u: Uklad, grupy: readonly (readonly Liczba[])[], policz: Policz): readonly Proba[] {
  const liczby = grupy.flat();

  return liczby.length <= NAJWIECEJ_POJEDYNCZYCH ? probyPojedyncze(u, liczby, policz) : probyRazem(u, grupy, policz);
}

function probyRazem(u: Uklad, grupy: readonly (readonly Liczba[])[], policz: Policz): readonly Proba[] {
  return grupy.flatMap((zrodla) => (zrodla.length === 0 ? [] : [{ zrodla, inne: RAZEM.map((razy) => razNaZawsze(() => policz(zrodla.reduce((inny, l, i) => zWartoscia(inny, l, l.wartosc * (razy[i % razy.length] ?? 1)), u)))) }]));
}

function probyBetonu(u: Uklad, policz: Policz): readonly Proba[] {
  const dane = Liczba.dane(u).materialy;

  return u.materialy.flatMap((m, nr) => {
    const widok = dane[nr];

    if (m.rodzaj !== 'beton' || widok?.rodzaj !== 'beton') return [];

    return [{ zrodla: [Wybor.zPola(widok, 'beton')], inne: KLASY_BETONU.filter((klasa) => klasa !== m.beton).slice(-1).map((klasa) => razNaZawsze(() => policz(zmienPole(u, ['materialy', String(nr), 'beton'], klasa)))) }];
  });
}

const bezMiejsca = (o: Uklad['obciazenia'][number]): string => JSON.stringify({ ...o, id: null, ...('prety' in o && { prety: null }) });

function jednakoweObciazenia(u: Uklad, id: string): readonly (readonly Liczba[])[] {
  const dane = Liczba.dane(u).obciazenia;
  const grupy = new Map<string, readonly Liczba[]>();

  for (const [nr, o] of u.obciazenia.entries()) if (o.przypadek === id) grupy.set(bezMiejsca(o), [...(grupy.get(bezMiejsca(o)) ?? []), ...dane.slice(nr, nr + 1).flatMap((widok) => niezerowe(liczbyW(widok)))]);

  return [...grupy.values()];
}

const dajeSieZmienicTroche = ({ pochodzenie }: Liczba): boolean => pochodzenie.rodzaj === 'dane' && !jestCalkowite(pochodzenie.sciezka.at(-1) ?? '');

function wybrane(proby: readonly Proba[], teraz: RygielZSilami, wartosc: WartoscWRamie): readonly ZrodloLiczby[] {
  const przed = wartosc(teraz.projekt, teraz.przypadki);
  const zmieniona = (po: RygielZSilami | null): boolean => !po || po.przypadki.length !== teraz.przypadki.length || !taSama(przed, wartosc(po.projekt, po.przypadki));

  return proby.flatMap(({ zrodla, inne }) => (inne.some((policzona) => zmieniona(policzona())) ? zrodla : []));
}

function zrodlaPoRysach(u: Uklad, policz: Policz): (wartosc: WartoscWRamie) => readonly ZrodloLiczby[] {
  const { wezly, przekroje, materialy, elementy = [], obciazenia } = Liczba.dane(u);
  const grupy = [liczbyW(wezly), ...przekroje.map(liczbyW), ...materialy.map(liczbyW), ...elementy.map(liczbyW), ...u.przypadki.map((p) => obciazenia.filter((o) => o.przypadek === p.id).flatMap(liczbyW))];
  let teraz: RygielZSilami | null = null;
  let proby: readonly Proba[] | null = null;

  return (wartosc) => {
    teraz ??= policz(u);
    proby ??= [...probyRazem(u, grupy.map((g) => niezerowe(g).filter(dajeSieZmienicTroche)), policz), ...probyBetonu(u, policz)];

    return teraz ? wybrane(proby, teraz, wartosc) : [];
  };
}

export function zrodlaRygla(u: Uklad, policz: Policz, policzPoRysach: Policz): ZrodlaRamy {
  const { wezly, prety, przekroje, materialy, laczniki = [] } = Liczba.dane(u);
  let teraz: RygielZSilami | null = null;
  let wspolne: readonly Proba[] | null = null;
  const odObciazen = new Map<string, readonly Proba[]>();

  const zeWspolnych = () => (wspolne ??= [...probyGrup(u, [liczbyW(wezly), ...przekroje.map(liczbyW), ...materialy.map(liczbyW), liczbyW(prety), liczbyW(laczniki)].map(niezerowe), policz), ...probyBetonu(u, policz)]);

  const zObciazenia = (id: string): readonly Proba[] => {
    const proby = odObciazen.get(id) ?? probyGrup(u, jednakoweObciazenia(u, id), policz);
    odObciazen.set(id, proby);

    return proby;
  };

  return {
    coZmienia: (idObciazenia, wartosc) => {
      const rygiel = (teraz ??= policz(u));

      if (!rygiel) return [];

      return wybrane([...zeWspolnych(), ...(idObciazenia === null ? u.przypadki.flatMap((p) => zObciazenia(p.id)) : zObciazenia(idObciazenia))], rygiel, wartosc);
    },
    coZmieniaPoRysach: zrodlaPoRysach(u, policzPoRysach),
  };
}

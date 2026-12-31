import type { ReactNode } from 'react';
import { geometriaPrzekroju, momentWstepny, TABELA_ODDZIALYWAN, wymiaryWstepne, zastepczeRownomierne, zbudujModel, type Krok, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { ciagiPretow, type Pret, type Uklad } from '@strzemie/uklady';
import { zapis } from '../../format.ts';
import { wZapisie } from '../../obliczenia/oznaczenia.ts';
import { jestZRamy } from '@strzemie/edycja/z-ramy';
import { belkaZPreta, daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { gabaryt, konce, nazwaPreta, nazwaRygla, pret, rola, wWezle } from '@strzemie/edycja/uklad';
import { krokiZNaglowkiem } from '../kroki.tsx';
import type { Wybor } from '../Okno.tsx';
import { bezRadyOProporcji, STOPIEN_ZBROJENIA } from '../wstepne.ts';
import { naKartki } from './Tabele.tsx';

const WYSOKOSC_SLUPA_DO_SZEROKOSCI = 1.5;

export interface WstepnyRygiel {
  readonly prety: readonly string[];
  readonly nazwa: string;
  readonly l: number;
  readonly g: number;
  readonly q: number;
  readonly MEd: number;
  readonly b: number;
  readonly h: number;
  readonly przyjeto: number;
  readonly kroki: readonly Krok[];
}

interface WstepnySlup {
  readonly nazwa: string;
  readonly b: number;
  readonly h: number;
  readonly przyjeto: string;
}

interface NaMetr {
  readonly g: number;
  readonly q: number;
}

function charakterystyczne(u: Uklad, { obciazenia, belka: { dlugosc } }: Projekt): NaMetr {
  const przypadek = new Map(u.obciazenia.map((o) => [o.id, u.przypadki.find((p) => p.id === o.przypadek)!]));
  const wPrzypadkach = Map.groupBy(obciazenia.filter((o) => !jestZRamy(o)), (o: Obciazenie) => przypadek.get(o.id)?.id);

  const wartosci = [...wPrzypadkach].flatMap(([id, lista]) => {
    const p = u.przypadki.find((q) => q.id === id);

    return p && p.dzialanie !== 'wiatr' ? [{ p, naMetr: zastepczeRownomierne(lista, dlugosc) }] : [];
  });

  const stale = wartosci.filter(({ p }) => TABELA_ODDZIALYWAN[p.dzialanie].grupa === 'stale');
  const zmienne = Map.groupBy(wartosci.filter((w) => !stale.includes(w)), ({ p }) => p.grupa ?? p.id);

  return { g: stale.reduce((s, w) => s + w.naMetr, 0), q: [...zmienne.values()].reduce((s, wGrupie) => s + Math.max(...wGrupie.map((w) => w.naMetr)), 0) };
}

function wstepnyRygiel(u: Uklad, prety: readonly string[]): WstepnyRygiel[] {
  const p = pret(u, prety[0]!);

  if (!daSieOtworzyc(u, p)) return [];
  const projekt = belkaZPreta(u, p.id);
  const { ksztalt } = projekt.przekroj;

  if (ksztalt !== 'prostokat' && ksztalt !== 'teowy') return [];
  const { g, q } = charakterystyczne(u, projekt);

  if (g + q <= 0) return [];
  const l = projekt.belka.dlugosc;
  const b = Math.min(...geometriaPrzekroju(projekt.przekroj).srodniki.map((s) => s.b));
  const moment = momentWstepny({ g, q, l }, projekt.parametry);
  const w = wymiaryWstepne(zbudujModel(projekt), moment.MEd, b, STOPIEN_ZBROJENIA);

  return [{ prety, nazwa: nazwaRygla(u, p), l, g, q, MEd: moment.MEd, b, h: w.h, przyjeto: projekt.przekroj.h, kroki: [...moment.kroki, ...bezRadyOProporcji(w.kroki, w.proporcjonalna)] }];
}

export const wstepneRygle = (u: Uklad): WstepnyRygiel[] => [...new Set(ciagiPretow(u).values())].flatMap((ciag) => wstepnyRygiel(u, ciag));

function wstepnySlup(u: Uklad, p: Pret, rygle: readonly WstepnyRygiel[]): WstepnySlup[] {
  const wymiar = u.przekroje.find((s) => s.id === p.przekroj);

  if (rola(u, p) !== 'slup' || !wymiar) return [];
  const wWezlach = konce(u, p).flatMap((w) => wWezle(u, w.id).map((q) => q.id));
  const szerokosci = rygle.flatMap((r) => (r.prety.some((id) => wWezlach.includes(id)) ? [r.b] : []));

  if (szerokosci.length === 0) return [];
  const b = Math.max(...szerokosci);
  const { h, b: szerokosc } = gabaryt(wymiar);

  return [{ nazwa: nazwaPreta(u, p), b, h: WYSOKOSC_SLUPA_DO_SZEROKOSCI * b, przyjeto: `${zapis(szerokosc, 0)} × ${zapis(h, 0)}` }];
}

const DOPISEK = 'Obciążenia są charakterystyczne, bez ciężaru rygla, zmienne wszystkie naraz, bez wiatru. Moment to 0,8 momentu belki swobodnej, z obciążenia obliczeniowego większego o 10% na ciężar rygla. Stopień zbrojenia to 1%. O tym, czy przyjęty przekrój wystarcza, mówi dopiero sprawdzenie nośności.';

export function wymiaryWstepneRamy(u: Uklad, { pelne, zapisLiter }: Pick<Wybor, 'pelne' | 'zapisLiter'>, wOpisie: ReadonlySet<string>): ReactNode[] {
  const rygle = wstepneRygle(u);

  if (rygle.length === 0) return [];
  const slupy = u.prety.flatMap((p) => wstepnySlup(u, p, rygle));
  const zKrokami = pelne ? rygle.filter((r) => r.prety.some((id) => wOpisie.has(id))) : [];

  return [
    ...naKartki({
      nazwa: 'Rygle, z momentu wstępnego',
      naglowek: <tr><th scope="col">Rygiel</th><th scope="col">l, m</th><th scope="col">g<sub>k</sub>, kN/m</th><th scope="col">q<sub>k</sub>, kN/m</th><th scope="col">M<sub>Ed</sub>, kNm</th><th scope="col">b, mm</th><th scope="col">h potrzebne, mm</th><th scope="col">h przyjęte, mm</th></tr>,
      wiersze: rygle.map((r) => <tr key={r.nazwa}><th scope="row">{r.nazwa}</th><td>{zapis(r.l, 2)}</td><td>{zapis(r.g, 2)}</td><td>{zapis(r.q, 2)}</td><td>{zapis(r.MEd, 1)}</td><td>{zapis(r.b, 0)}</td><td>{zapis(r.h, 0)}</td><td><b>{zapis(r.przyjeto, 0)}</b></td></tr>),
      dopisek: DOPISEK,
    }),
    ...zKrokami.flatMap((r) => krokiZNaglowkiem(`wstepnie-${r.nazwa}`, <h3>{r.nazwa}, wymiary wstępne</h3>, wZapisie(r.kroki, zapisLiter))),
    ...(slupy.length > 0 ? naKartki({
      nazwa: 'Słupy, z szerokości rygla',
      naglowek: <tr><th scope="col">Słup</th><th scope="col">b jak rygiel, mm</th><th scope="col">h = 1,5·b, mm</th><th scope="col">Przyjęto b × h, mm</th></tr>,
      wiersze: slupy.map((s) => <tr key={s.nazwa}><th scope="row">{s.nazwa}</th><td>{zapis(s.b, 0)}</td><td>{zapis(s.h, 0)}</td><td><b>{s.przyjeto}</b></td></tr>),
    }) : []),
  ];
}

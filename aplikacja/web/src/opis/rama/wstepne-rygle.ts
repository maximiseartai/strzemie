import { geometriaPrzekroju, momentWstepny, TABELA_ODDZIALYWAN, wymiaryWstepne, zastepczeRownomierne, zbudujModel, type Krok, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { ciagiPretow, type Uklad } from '@strzemie/uklady';
import { jestZRamy } from '@strzemie/edycja/z-ramy';
import { belkaZPreta, daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { nazwaRygla, pret } from '@strzemie/edycja/uklad';
import { zJednostka } from '../../format.ts';
import { bezRadyOProporcji, STOPIEN_ZBROJENIA, type WstepneKartki } from '../wstepne.ts';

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

export function wstepneRygla(u: Uklad, idPreta: string): WstepneKartki | null {
  const r = wstepneRygle(u).find((q) => q.prety.includes(idPreta));

  return r ? { kroki: r.kroki, zdanie: `na moment wstępny ${zJednostka(r.MEd, 'moment')} przy b = ${zJednostka(r.b, 'wymiar')} i 1% zbrojenia trzeba h = ${zJednostka(r.h, 'wymiar')}. Przyjęto ${zJednostka(r.przyjeto, 'wymiar')}` } : null;
}

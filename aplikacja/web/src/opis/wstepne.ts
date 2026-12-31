import { betonKlasy, geometriaPrzekroju, momentWstepny, plytaWstepna, slupWstepny, stalGatunku, stopaWstepna, TABELA_ODDZIALYWAN, wymiaryWstepne, zastepczeRownomierne, type Krok, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { CIEZAR_BEZ_PLYTY, materialyStropu, zestawySil } from '@strzemie/strop';
import { zapis, zJednostka } from '../format.ts';
import type { OpisStropu, PozycjaOpisu, Rachunek } from './tresc.ts';

export const STOPIEN_ZBROJENIA = 0.01;

export interface WstepneKartki {
  readonly zdanie: string;
  readonly kroki: readonly Krok[];
}

interface Przeslo {
  readonly g: number;
  readonly q: number;
  readonly l: number;
}

const PROPORCJA = 'b / h';

export const bezRadyOProporcji = (kroki: readonly Krok[], proporcjonalna: boolean): Krok[] => kroki.filter((k) => proporcjonalna || k.symbol !== PROPORCJA);

function wPrzesle(o: Obciazenie, a: number, b: number): Obciazenie[] {
  if (o.rodzaj === 'sila') return o.x > a && o.x < b ? [{ ...o, x: o.x - a }] : [];

  if (o.rodzaj !== 'liniowe') return [];
  const [x1, x2] = [Math.max(o.x1, a), Math.min(o.x2, b)];
  const q = (x: number): number => o.q1 + ((o.q2 - o.q1) * (x - o.x1)) / (o.x2 - o.x1);

  return x2 > x1 ? [{ ...o, x1: x1 - a, x2: x2 - a, q1: q(x1), q2: q(x2) }] : [];
}

function przesla({ belka, obciazenia }: Projekt): Przeslo[] {
  const osie = belka.podpory.map((p) => p.x).toSorted((a, b) => a - b);
  const zPozycji = obciazenia.filter((o) => o.id !== CIEZAR_BEZ_PLYTY);
  const naMetr = (stale: boolean, a: number, b: number): number => zastepczeRownomierne(zPozycji.filter((o) => (TABELA_ODDZIALYWAN[o.dzialanie].grupa === 'stale') === stale).flatMap((o) => wPrzesle(o, a, b)), b - a);

  return osie.slice(1).map((b, i) => ({ l: b - osie[i]!, g: naMetr(true, osie[i]!, b), q: naMetr(false, osie[i]!, b) }));
}

function zRozpietosci({ plyta: { belka, grubosc } }: Extract<Rachunek, { rodzaj: 'plyta' }>): WstepneKartki {
  const osie = belka.podpory.map((p) => p.x).toSorted((a, b) => a - b);
  const { od, do: dokad, kroki } = plytaWstepna(Math.max(...osie.slice(1).map((x, i) => x - osie[i]!)));

  return { kroki, zdanie: `od l/30 do l/20, czyli od ${zapis(od, 0)} do ${zJednostka(dokad, 'wymiar')}. Przyjęto ${zJednostka(grubosc, 'wymiar')}` };
}

function zMomentu({ projekt, wynik }: Extract<Rachunek, { rodzaj: 'belka' }>): WstepneKartki | null {
  const { ksztalt, h } = projekt.przekroj;

  if (!wynik.ok || (ksztalt !== 'prostokat' && ksztalt !== 'teowy')) return null;
  const momenty = przesla(projekt).map((p) => momentWstepny(p, projekt.parametry));
  const [pierwszy, ...reszta] = momenty;

  if (!pierwszy) return null;
  const moment = reszta.reduce((a, b) => (b.MEd > a.MEd ? b : a), pierwszy);

  if (moment.MEd <= 0) return null;
  const b = Math.min(...geometriaPrzekroju(projekt.przekroj).srodniki.map((s) => s.b));
  const w = wymiaryWstepne(wynik.model, moment.MEd, b, STOPIEN_ZBROJENIA);

  return { kroki: [...moment.kroki, ...bezRadyOProporcji(w.kroki, w.proporcjonalna)], zdanie: `na moment wstępny ${zJednostka(moment.MEd, 'moment')} przy b = ${zJednostka(b, 'wymiar')} i 1% zbrojenia trzeba h = ${zJednostka(w.h, 'wymiar')}. Przyjęto ${zJednostka(h, 'wymiar')}` };
}

type Wstepna = Pick<PozycjaOpisu, 'sily' | 'element' | 'rachunek'>;

function najwiekszaSila({ t }: Pick<OpisStropu, 't'>, { sily, element: e }: Wstepna): number {
  if (!sily.przekroje || (e.rodzaj !== 'slup' && e.rodzaj !== 'stopa')) return 0;

  return Math.max(...zestawySil(sily.przekroje, t.ustawienia.skladanie, e.rodzaj === 'slup' ? e.slup.parametry : e.stopa.parametry).map((z) => z.Ndol));
}

export const wstepneBelki = (r: Extract<Rachunek, { rodzaj: 'plyta' | 'belka' }>): WstepneKartki | null => (r.rodzaj === 'plyta' ? zRozpietosci(r) : zMomentu(r));

export function wstepneStropu(o: Pick<OpisStropu, 't'>, p: Wstepna): WstepneKartki | null {
  const { element: e, rachunek: r } = p;

  if (r.rodzaj === 'plyta' || r.rodzaj === 'belka') return wstepneBelki(r);
  const N = najwiekszaSila(o, p);

  if (N <= 0) return null;

  if (e.rodzaj === 'slup' && e.slup.przekroj.ksztalt === 'prostokat') {
    const { b, h } = e.slup.przekroj;
    const m = materialyStropu(o.t);
    const w = slupWstepny({ N, b, ro: STOPIEN_ZBROJENIA, beton: betonKlasy(m.beton), stal: stalGatunku(m.stalPodluzna), parametry: e.slup.parametry });

    return { kroki: w.kroki, zdanie: `na N_Ed = ${zJednostka(N, 'sila')} przy b = ${zJednostka(b, 'wymiar')} i 1% zbrojenia trzeba h = ${zapis(w.wymiar, 0)}\u202fmm, bez momentu i smukłości. Przyjęto ${zJednostka(h, 'wymiar')}` };
  }

  if (e.rodzaj === 'stopa' && r.rodzaj === 'stopa' && r.wynik?.ok && r.wynik.dane.grunt.rodzaj === 'opor') {
    const { q } = r.wynik.dane.grunt;
    const w = stopaWstepna(N, q);

    return { kroki: w.kroki, zdanie: `na N_Ed = ${zJednostka(N, 'sila')} i opór ${zJednostka(q, 'nacisk')} trzeba około ${zJednostka(w.wymiar, 'polozenie')} boku. Przyjęto ${zapis(e.stopa.B, 2)} × ${zJednostka(e.stopa.L, 'polozenie')}` };
  }

  return null;
}

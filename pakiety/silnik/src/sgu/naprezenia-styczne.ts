/**
 * Naprężenia styczne w przekroju: od siły poprzecznej po wysokości i od skręcania na obwodzie.
 *
 * Przed zarysowaniem τ = V·S/(I·b). Na styku półki i środnika moment statyczny S jest ciągły, a szerokość skacze, więc τ skacze
 * w stosunku szerokości. Po zarysowaniu beton rozciągany nie pracuje: między prętami a osią obojętną przepływ jest stały
 * i równy V/z, a w strefie ściskanej maleje do zera na krawędzi. N, mm, MPa.
 */
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import type { Geometria, Pas } from '../przekroj/geometria.ts';
import { pasBoczny } from '../sgn/scinanie-bok.ts';
import { przekrojZastepczy } from '../sgn/skrecanie.ts';
import { wysokoscUzyteczna } from '../sgn/wspolne.ts';
import type { NaprezeniaStyczne } from '../wyniki.ts';
import { fazaII, przekrojSekcji } from './odpowiedz.ts';
import { odwroc } from './rownowaga.ts';

export interface SilyPrzekroju {
  /** kNm. Znak wskazuje stronę rozciąganą. */
  M: number;
  /** kN. */
  V: number;
  /** kNm. */
  T: number;
  /** Oś obojętna od spodu, mm, gdy jest już policzona. Bez niej bierzemy ją z liniowej fazy II. */
  yOsi?: number | null;
  /** Siły w bok, gdy belka zgina się też w tym kierunku. */
  bok?: { M: number; V: number } | null;
}

type Punkt = NaprezeniaStyczne['rozklad'][number];

/** Punkty wykresu na jeden pas o stałej lub liniowo zmiennej szerokości. */
const PODZIAL = 8;

/** Naprężenia bez znaku. Kierunek przepływu na obwodzie zmienia się ze znakiem `T`. */
export function naprezeniaStyczne(model: Model, sekcja: Sekcja, sily: SilyPrzekroju, zarysowany: boolean): NaprezeniaStyczne {
  const V = Math.abs(sily.V) * 1e3;
  const strona = sily.M < 0 ? 'gora' : 'dol';
  const geometria = pracujacy(model, sekcja, strona);
  const d = wysokoscUzyteczna(model, sekcja, strona);
  // Bez prętów po stronie rozciąganej nie ma kratownicy. Ostatni stan takiej belki to chwila tuż przed pęknięciem.
  const rozklad = zarysowany && d > 0
    ? poZarysowaniu(geometria, V, strona, d, sily.yOsi ?? osFazyII(model, sekcja, strona))
    : przedZarysowaniem(geometria, V);
  return {
    rozklad,
    najwieksze: rozklad.reduce((a, b) => (b.tau > a.tau ? b : a)),
    skrecanie: przeplywSkrecania(model, sekcja, sily.T),
    ...(sily.bok && { bok: odSilyBocznej(model, sekcja, sily.bok, zarysowany) }),
  };
}

/**
 * Od siły bocznej, w poprzek belki. Liczy się prostokąt, który przenosi ją w obliczeniach nośności: środnik, a w skrzynce obie płyty.
 * Przed zarysowaniem to parabola, a po nim stały przepływ V/z między prętami a strefą ściskaną, która maleje do zera na krawędzi.
 */
function odSilyBocznej(model: Model, sekcja: Sekcja, { M, V }: { M: number; V: number }, zarysowany: boolean): NonNullable<NaprezeniaStyczne['bok']> {
  const { srodniki } = model.geometria;
  const strona = M < 0 ? 'tyl' : 'przod';
  const { b, d } = pasBoczny(model, sekcja, strona);
  const [od, dokad] = [srodniki[0]!.z - srodniki[0]!.b / 2, srodniki.at(-1)!.z + srodniki.at(-1)!.b / 2];
  const szerokosc = dokad - od;
  const sila = Math.abs(V) * 1e3;
  const poRysie = zarysowany && d > 0;
  const rozklad = podziel(od, dokad, 2 * PODZIAL).map((z) => {
    if (!poRysie) {
      const t = (z - od) / szerokosc;
      return { z, tau: (6 * sila * t * (1 - t)) / (b * szerokosc) };
    }
    // Odległość od krawędzi ściskanej. Strefę ściskaną przyjmujemy jako resztę po ramieniu sił 0,9·d, czyli 0,2·d.
    const s = strona === 'przod' ? z - od : dokad - z;
    const udzial = s > d ? 0 : Math.min(1, s / (0.2 * d));
    return { z, tau: (udzial * sila) / (b * 0.9 * d) };
  });
  return { rozklad, najwieksze: rozklad.reduce((a, c) => (c.tau > a.tau ? c : a)) };
}

const szerokosc = ({ y0, y1, b0, b1 }: Pas, y: number): number => b0 + ((b1 - b0) * (y - y0)) / (y1 - y0);

function podziel(od: number, dokad: number, ile = PODZIAL): number[] {
  return Array.from({ length: ile + 1 }, (_, i) => (i === ile ? dokad : od + ((dokad - od) * i) / ile));
}

function przedZarysowaniem(g: Geometria, V: number): Punkt[] {
  return g.pasy.flatMap((pas) => {
    const miejsca = [...podziel(pas.y0, pas.y1), ...(g.yc > pas.y0 && g.yc < pas.y1 ? [g.yc] : []), ...szczytSkosu(g, pas)];
    return miejsca.sort((a, b) => a - b).map((y): Punkt => {
      const b = szerokosc(pas, y);
      return { y, tau: b > 0 ? (V * Math.max(0, g.S(y))) / (g.I * b) : 0 };
    });
  });
}

/** Miejsce, w którym S/b jest największe w pasie o pochyłych bokach. Nie leży na osi ciężkości, bo szerokość się tam zmienia. */
function szczytSkosu(g: Geometria, pas: Pas): number[] {
  const m = (pas.b1 - pas.b0) / (pas.y1 - pas.y0);
  if (m === 0) return [];
  const pochodna = (y: number) => -(szerokosc(pas, y) ** 2) * (y - g.yc) - g.S(y) * m;
  let [a, b] = [pas.y0, pas.y1];
  if (!(pochodna(a) > 0 && pochodna(b) < 0)) return [];
  for (let i = 0; i < 40; i++) {
    const srodek = (a + b) / 2;
    if (pochodna(srodek) > 0) a = srodek;
    else b = srodek;
  }
  return [(a + b) / 2];
}

function poZarysowaniu(g: Geometria, V: number, strona: 'dol' | 'gora', d: number, yOsi: number): Punkt[] {
  const { h, bw, pasy, polki } = g;
  const przeplyw = V / (0.9 * d);
  const yPretow = strona === 'dol' ? h - d : d;
  const calosc = g.nad(0);
  /** Moment statyczny ściskanej części odciętej na wysokości `y`, względem osi obojętnej. Tyle siły ściskającej leży już za nią. */
  const zaCieciem = (y: number) => {
    const nad = g.nad(y);
    return strona === 'dol' ? nad.S - yOsi * nad.A : yOsi * (calosc.A - nad.A) - (calosc.S - nad.S);
  };
  const calaSciskana = zaCieciem(yOsi);
  const udzial = (y: number): number => {
    const odPretow = strona === 'dol' ? y - yPretow : yPretow - y;
    const wSciskanej = strona === 'dol' ? y > yOsi : y < yOsi;
    if (odPretow < 0) return 0;
    return wSciskanej && calaSciskana > 0 ? Math.max(0, zaCieciem(y) / calaSciskana) : 1;
  };
  return pasy.flatMap((pas) => {
    const wPolce = polki.some((p) => pas.y0 >= p.y0 && pas.y1 <= p.y1);
    const granice = [pas.y0, ...[yPretow, yOsi].filter((y) => y > pas.y0 && y < pas.y1), pas.y1].sort((a, b) => a - b);
    return granice.slice(1).flatMap((y1, i) => {
      const y0 = granice[i]!;
      const srodek = (y0 + y1) / 2;
      // Za prętami nie ma przepływu, a na samej ich wysokości wykres skacze.
      const pracuje = strona === 'dol' ? srodek > yPretow : srodek < yPretow;
      const prosty = !pracuje || (strona === 'dol' ? srodek < yOsi : srodek > yOsi);
      return podziel(y0, y1, prosty && !wPolce ? 1 : PODZIAL).map((y): Punkt => {
        // W środniku obowiązuje najmniejsza szerokość, tak jak w (6.8) i (6.9). W półce ta sama siła ma szerszy beton.
        const b = wPolce ? szerokosc(pas, y) : bw;
        return { y, tau: pracuje ? (przeplyw * udzial(y)) / b : 0 };
      });
    });
  });
}

function osFazyII(model: Model, sekcja: Sekcja, strona: 'dol' | 'gora'): number {
  const prosto = przekrojSekcji(model, sekcja, strona);
  const { yOsi } = fazaII(strona === 'dol' ? prosto : odwroc(prosto), model.stal.Es / model.beton.Ecm);
  return strona === 'dol' ? yOsi : model.geometria.h - yOsi;
}

function przeplywSkrecania(model: Model, sekcja: Sekcja, T: number): NaprezeniaStyczne['skrecanie'] {
  if (T === 0) return [];
  const { rury, udzialy } = przekrojZastepczy(model, sekcja);
  return rury.flatMap((r, i) => {
    if (r.Ak === 0) return [];
    const q = (Math.abs(T) * 1e6 * udzialy[i]!) / (2 * r.Ak);
    return r.scianki.map(({ od, do: dokad, t }) => ({ rura: i, ...(T > 0 ? { od, do: dokad } : { od: dokad, do: od }), t, q, tau: q / t }));
  });
}

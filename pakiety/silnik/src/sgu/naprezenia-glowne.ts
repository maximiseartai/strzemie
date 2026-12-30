/**
 * Naprężenia główne w dowolnym punkcie przekroju, dopóki beton jest cały.
 *
 * σ jest z fazy I, z prętami zamienionymi na beton, a τ ze wzoru VS/(Ib) na samym betonie, tak jak w `naprezenia-styczne.ts`. Oba wzory
 * zakładają, że pracuje cały przekrój, więc mówią, gdzie i w którą stronę beton pęknie, a nie co dzieje się w nim po rysie.
 * Kierunki składowych τ są na ściance zwróconej ku rosnącemu x. N, mm, MPa.
 */
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import type { Geometria, Punkt } from '../przekroj/geometria.ts';
import { skrecanieSprezyste } from '../przekroj/skrecanie-sprezyste.ts';
import { pasBoczny } from '../sgn/scinanie-bok.ts';
import type { Analiza, IdStanu } from '../wyniki.ts';
import { alfaPrawa, doUkladuPrzekroju, odpowiedz, plaszczyznaFazyI, type PrawoMaterialu } from './odpowiedz.ts';
import { prawoStanu } from './pola.ts';
import { przekrojUzytkowy } from './przekroj-ukosny.ts';

export interface NaprezeniaGlowne {
  /** Największe naprężenie, MPa. W belce nigdy nie jest ściskaniem, bo w poprzek niej nic nie naciska. */
  s1: number;
  /** Najmniejsze naprężenie, MPa. Nigdy nie jest rozciąganiem. */
  s2: number;
  /** Kierunek σ₁ od osi belki, stopnie, dodatni w stronę dodatniego τ. Od -90 do 90. */
  kat: number;
}

/** Płaski stan naprężenia, w którym w poprzek belki nic nie działa. */
export function naprezeniaGlowne(sigma: number, tau: number): NaprezeniaGlowne {
  const R = Math.hypot(sigma / 2, tau);
  // Iloczyn naprężeń głównych to -τ². Dzięki temu mniejsze z nich nie ginie w zaokrągleniach przy dużym σ.
  const wieksze = Math.abs(sigma) / 2 + R;
  const mniejsze = wieksze === 0 ? 0 : (tau * tau) / wieksze;
  const [s1, s2] = sigma >= 0 ? [wieksze, -mniejsze] : [mniejsze, -wieksze];
  return { s1, s2: s2 || 0, kat: (Math.atan2(2 * tau || 0, sigma) * 90) / Math.PI };
}

export interface StanPunktu {
  sigma: number;
  tau: Punkt;
}

export interface SilyPunktu {
  /** kNm i kN, znaki jak w całym silniku. */
  M: number;
  V: number;
  T: number;
  N?: number;
  bok?: { M: number; V: number } | null;
}

/** Naprężenia w każdym punkcie niezarysowanego przekroju pod danymi siłami. */
export function poleNiezarysowane(model: Model, sekcja: Sekcja, sily: SilyPunktu, prawo: PrawoMaterialu): (p: Punkt) => StanPunktu {
  const { M, V, T, N = 0, bok } = sily;
  const strona = M < 0 ? 'gora' : 'dol';
  const liniowe: PrawoMaterialu = { rodzaj: 'liniowe', alfaE: alfaPrawa(model, prawo) };
  const Ec = model.stal.Es / liniowe.alfaE;
  let sigma: (p: Punkt) => number;
  if (model.przestrzen) {
    const { yc, zc } = model.geometria;
    const s = przekrojUzytkowy(model, sekcja, liniowe).stan({ N: N * 1e3, M: M * 1e6, Mbok: (bok?.M ?? 0) * 1e6 }, 0, null, false);
    sigma = ({ y, z }) => Ec * (s.e0 + s.ky * (y - yc) + s.kz * (z - zc));
  } else {
    const o = odpowiedz(model, sekcja, strona, liniowe);
    const { eps0, kappa } = doUkladuPrzekroju(o, plaszczyznaFazyI(o, Math.abs(M) * 1e6));
    sigma = ({ y }) => Ec * (eps0 - kappa * y);
  }
  const odV = odScinania(pracujacy(model, sekcja, strona), V * 1e3);
  const odT = T === 0 ? null : skrecanieSprezyste(model.geometria);
  const odBoku = bok ? odSilyBocznej(model, sekcja, bok) : null;
  return (p) => {
    const tau = odV(p);
    if (odT) {
      const jednostkowe = odT.tau(p);
      tau.y += jednostkowe.y * T * 1e6;
      tau.z += jednostkowe.z * T * 1e6;
    }
    if (odBoku) tau.z += odBoku(p);
    return { sigma: sigma(p), tau };
  };
}

/**
 * Od siły poprzecznej. W środniku VS/(Ib) w pionie, a w tej części półki, która wystaje, V·S/(I·t) w poziomie, bo tam siła płynie do środnika.
 * Przy pochyłej krawędzi naprężenie idzie wzdłuż niej: na brzegu, na który nic nie działa, nie może mieć składowej prostopadłej.
 * Kątownik, który pod pionową siłą zgina się też w bok, dostaje ten sam wzór, więc tam to przybliżenie.
 */
function odScinania(g: Geometria, V: number): (p: Punkt) => Punkt {
  const { I, yc, h, srodniki, polki, otwor } = g;
  const lity = polki.length === 0;
  const [pierwszy] = srodniki as [Geometria['srodniki'][number]];
  return ({ y, z }) => {
    const srodnik = srodniki.find((s) => Math.abs(z - s.z) <= s.b / 2 + 1e-6);
    if (lity || srodnik) {
      const b = g.szerokosc(y);
      const pion = b > 0 && b < Infinity ? (-V * Math.max(0, g.S(y))) / (I * b) : 0;
      return { y: pion, z: lity ? (pion * z * (pierwszy.bGora - pierwszy.bDol)) / (h * b) : 0 };
    }
    const polka = polki.find((q) => y >= q.y0 - 1e-6 && y <= q.y1 + 1e-6);
    if (!polka) return { y: 0, z: 0 };
    const { strona, grubosc } = polka;
    const gora = strona === 'gora';
    const wSkrzynce = otwor !== null && Math.abs(z) < srodniki.at(-1)!.z;
    const wysieg = otwor ? 0 : polka.wysiegi[0]!;
    // Odcięta część zaczyna się tam, gdzie przepływ jest zerem: na wolnym końcu, a w skrzynce między ściankami w osi symetrii.
    // Beton poza szerokością współpracującą nie przenosi nic.
    const u = wSkrzynce ? Math.abs(z) : Math.max(0, (otwor ? polka.b / 2 : pierwszy.b / 2 + wysieg) - Math.abs(z));
    const skos = otwor ? 0 : (polka.y1 - polka.y0 - grubosc) / wysieg;
    const t = grubosc + skos * u;
    const pole = grubosc * u + (skos * u * u) / 2;
    const kwadrat = grubosc * grubosc * u + grubosc * skos * u * u + (skos * skos * u ** 3) / 3;
    const S = gora ? (h - yc) * pole - kwadrat / 2 : kwadrat / 2 - yc * pole;
    const poziom = ((wSkrzynce ? 1 : -1) * Math.sign(z) * V * S) / (I * t);
    const odKrawedzi = gora ? (h - y) / t : -y / t;
    return { y: poziom * Math.sign(z) * skos * odKrawedzi, z: poziom };
  };
}

/** Od siły bocznej: parabola w tym samym prostokącie, który przenosi ją w obliczeniach nośności. */
function odSilyBocznej(model: Model, sekcja: Sekcja, { M, V }: { M: number; V: number }): (p: Punkt) => number {
  const { srodniki, otwor, polki } = model.geometria;
  const { b } = pasBoczny(model, sekcja, M < 0 ? 'tyl' : 'przod');
  const od = srodniki[0]!.z - srodniki[0]!.b / 2;
  const szerokosc = srodniki.at(-1)!.z + srodniki.at(-1)!.b / 2 - od;
  return ({ y, z }) => {
    const t = (z - od) / szerokosc;
    const pracuje = t > 0 && t < 1 && (!otwor || polki.some((q) => y >= q.y0 && y <= q.y1));
    return pracuje ? (6 * V * 1e3 * t * (1 - t)) / (b * szerokosc) : 0;
  };
}

/** Pole naprężeń w stacji, którą pokazuje `przekrojW`, pod siłami tego samego stanu. */
export function poleWMiejscu(model: Model, analiza: Analiza, stan: IdStanu, x: number): (p: Punkt) => StanPunktu {
  // Przy skoku siły są dwie stacje o tym samym x, a `przekrojW` bierze pierwszą.
  const i = model.x.reduce((naj, v, k) => (Math.abs(v - x) < Math.abs(model.x[naj]! - x) ? k : naj), 0);
  const { M, V, T, N, bok } = analiza.stany[stan].sily;
  const sily = { M: M[i]!, V: V[i]!, T: T[i]!, N: N?.[i] ?? 0, bok: bok ? { M: bok.M[i]!, V: bok.V[i]! } : null };
  return poleNiezarysowane(model, model.sekcje[model.sekcjaStacji[i]!]!, sily, prawoStanu(model, stan));
}

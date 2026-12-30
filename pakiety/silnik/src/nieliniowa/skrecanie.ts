/**
 * Skręcanie prawdziwej belki: sprężysty obrót, rysy spiralne, kratownica przestrzenna i zniszczenie. N, mm, MPa.
 *
 * Źródło: L. F. A. Bernardo, S. M. R. Lopes, Behaviour of concrete beams under torsion: NSC plain and hollow beams,
 * Materials and Structures 41 (2008) 1143-1167. Numery wzorów w komentarzach pochodzą z tej pracy.
 * https://cmadeubi.wordpress.com/wp-content/uploads/2013/06/behaviour-of-concrete-beams-under-torsion-nsc-plain-and-hollow-beams.pdf
 *
 * W przekroju teowym kratownicę tworzy sam środnik, tak jak w `sgn/skrecanie.ts`. Półki dokładają tylko sztywność przed rysą.
 */
import type { Model, Sekcja } from '../model.ts';
import { polePasa } from '../sgn/skrecanie.ts';
import { polePretow } from '../sgn/wspolne.ts';

export interface PrawoSkrecania {
  /** Moment rysujący, kNm. */
  Tcr: number;
  /** Największy moment, kNm. Równy `Tcr`, gdy zbrojenie nie przejmie tego, co niósł beton. */
  TR: number;
  /** Czy zbrojenie płynie, zanim belka się ukręci. Jeśli nie, miażdżą się ukośne pasma betonu. */
  plynie: boolean;
  /** Cotangens kąta między rysą a osią belki w chwili zniszczenia. */
  cotTheta: number;
  /** Obrót na metr belki, mrad/m, przy momencie `T` ≥ 0 (kNm). Rośnie z momentem. */
  skret(T: number): number;
}

/** Skrócenie betonu przy największym naprężeniu i przy zniszczeniu, wydłużenie stali przy zniszczeniu, rozdz. 4.4. */
const EPS_0 = 0.002;
const EPS_CU = 0.0035;
const EPS_SU = 0.01;
const PUNKTY = 20;

/** @param Ec moduł betonu w chwili, którą liczymy. Pełzanie zmniejsza sztywność przed zarysowaniem. */
export function prawoSkrecania(model: Model, sekcja: Sekcja, Ec: number): PrawoSkrecania {
  const { geometria: { bw, h, pasma }, beton: { fcm }, stal: { Es }, projekt: { zbrojenie: { otulina } } } = model;
  const x = Math.min(bw, h);
  const y = Math.max(bw, h);
  const Ac = x * y;
  const polki = pasma.filter((p) => p.b > bw).reduce((s, p) => s + saintVenant(p.b - bw, p.y1 - p.y0), 0);
  // (2): 0,3·Ec to moduł ścinania zmniejszony do 70%, tak jak w pomiarach.
  const GK1 = 0.3 * Ec * (saintVenant(x, y) + polki);

  const s = sekcja.strzemiona;
  const At = s ? s.Asw1 / s.rozstaw : 0;
  const c = otulina + (s ? s.srednica / 2 : 0);
  const [x1, y1] = [x - 2 * c, y - 2 * c];
  const Al = polePretow(model, sekcja, 'dol') + polePretow(model, sekcja, 'gora') + polePretow(model, sekcja, 'bok');
  const roL = Al / Ac;
  const roT = (At * 2 * (x1 + y1)) / Ac;
  // (8) i (11), przeliczone z cali i psi.
  const Tcr = 0.217 * y * (x * x + 6452) * Math.cbrt(fcm) * (1 + 4 * (roL + roT));

  const wezly: [T: number, skret: number][] = [[0, 0], [Tcr, Tcr / GK1]];
  let szczyt: PunktKratownicy | null = null;
  // Siła podłużna rozciąga dół i górę jednakowo, więc liczy się podwojone pole słabszego pasa.
  const AlSkuteczne = 2 * Math.min(polePasa(model, sekcja, 'dol'), polePasa(model, sekcja, 'gora'));
  if (At > 0 && AlSkuteczne > 0 && x1 > 0) {
    const galaz = krzywaKratownicy(model, x, y, AlSkuteczne, At);
    szczyt = galaz.reduce<PunktKratownicy | null>((m, p) => (m && m.T >= p.T ? m : p), null);
    if (szczyt && szczyt.T > Tcr) {
      // (16) do (19): prosta po zarysowaniu. Przecina oś momentów w ηTc, bo rdzeń betonu jeszcze pomaga.
      const he = 1.4 * (roL + roT) * x;
      const GK2 = (Es * (x1 * y1) ** 2 * Ac) / ((x1 + y1) ** 2 * ((2 * (Es / Ec) * Ac) / ((x1 + y1) * he) + 1 / roL + 1 / roT));
      const etaTc = 2 * ((x * x * y) / 3) * 0.1993 * Math.sqrt(fcm);
      const naProstej = (T: number) => Math.max(T / GK1, (T - etaTc) / GK2);
      wezly.push([Tcr * (1 + 1e-9), naProstej(Tcr)]);
      // Rozdz. 4.5: prosta obowiązuje do płynięcia albo do miejsca, w którym kratownica staje się od niej bardziej podatna.
      const rosnie = galaz.slice(0, galaz.indexOf(szczyt) + 1);
      const i = rosnie.findIndex((p, k) => {
        const dalej = rosnie[k + 1];
        return p.plynie || !dalej || (dalej.skret - p.skret) / (dalej.T - p.T) > 1 / GK2;
      });
      const przejscie = rosnie[i]!;
      const przesuniecie = przejscie.skret - naProstej(przejscie.T);
      for (const p of rosnie.slice(i)) {
        const [T0, skret0] = wezly[wezly.length - 1]!;
        if (p.T > T0) wezly.push([p.T, Math.max(p.skret - przesuniecie, skret0 * (1 + 1e-9))]);
      }
    }
  }
  const [TR, skretR] = wezly[wezly.length - 1]!;
  const niesieKratownica = szczyt !== null && TR > Tcr * (1 + 1e-9);
  return {
    Tcr: Tcr / 1e6,
    TR: TR / 1e6,
    plynie: niesieKratownica && szczyt!.plynie,
    cotTheta: niesieKratownica ? szczyt!.cotTheta : 1,
    skret(TkNm) {
      const T = TkNm * 1e6;
      // Ponad nośność belka już nie istnieje. Dalszy wzrost trzyma tylko prawo rosnące.
      if (T >= TR) return (skretR * T * 1e6) / TR;
      const k = wezly.findIndex(([t]) => t > T);
      const [a, b] = [wezly[k - 1]!, wezly[k]!];
      return (a[1] + ((b[1] - a[1]) * (T - a[0])) / (b[0] - a[0])) * 1e6;
    },
  };
}

/** Biegunowy moment bezwładności na skręcanie prostokąta wg de Saint-Venanta, wzór (3) ze ścisłym współczynnikiem β. */
function saintVenant(a: number, b: number): number {
  const [x, y] = a < b ? [a, b] : [b, a];
  const szereg = [1, 3, 5].reduce((s, n) => s + Math.tanh((n * Math.PI * y) / (2 * x)) / n ** 5, 0);
  return ((x ** 3 * y) / 3) * (1 - (192 / Math.PI ** 5) * (x / y) * szereg);
}

interface PunktKratownicy {
  T: number;
  /** rad/mm. */
  skret: number;
  plynie: boolean;
  cotTheta: number;
}

/** Krzywa moment-obrót kratownicy przestrzennej ze zmiennym kątem i osłabieniem betonu, (24) do (33). */
function krzywaKratownicy({ beton: { fcm }, stal, stalStrzemion }: Model, x: number, y: number, Al: number, At: number): PunktKratownicy[] {
  const { Es } = stal;
  const stan = { cL: 0, cT: 0, sigma: 0, Ao: 0, A: 0 };

  /** Zapisuje do `stan` naprężenie w paśmie i cos²α, sin²α z równowagi prętów i strzemion przy ściance grubości `td`. */
  const przyGrubosci = (eps: number, td: number): number => {
    const Ao = (x - td) * (y - td);
    const po = 2 * (x + y - 2 * td);
    const A = Ao / (2 * po * td);
    /** Równowaga jednego układu prętów: siła z (25) albo (26), wydłużenie z (27) albo (28). */
    const udzial = (pole: number, fy: number, p: number) => {
      const K = pole * Es * eps;
      return Math.min((Math.sqrt((K * K) / 4 + 4 * p * K * A) - K / 2) / (2 * p), (pole * fy) / p);
    };
    /** (31) liczone przy zadanym λ: im bardziej rozciągnięta ścianka w poprzek pasma, tym słabsze pasmo. */
    const oslabienie = (lambda: number): number => {
      stan.sigma = (srednieNaprezenie(eps, lambda) * fcm) / lambda;
      const p = td * stan.sigma;
      stan.cL = udzial(Al / po, stal.fyk, p);
      stan.cT = udzial(At, stalStrzemion.fyk, p);
      return Math.sqrt(Math.max(1, 2 * A * (1 / stan.cL + 1 / stan.cT) - 0.3));
    };
    // Osłabienie maleje, gdy zakładamy większe, więc rozwiązanie leży między 1 a tym, które daje 1.
    zero((lambda) => lambda - oslabienie(lambda), 1, oslabienie(1));
    stan.Ao = Ao;
    stan.A = A;
    return 1 - stan.cL - stan.cT;
  };

  const krzywa: PunktKratownicy[] = [];
  for (let k = 1; k <= PUNKTY; k++) {
    const eps = (EPS_CU * k) / PUNKTY;
    const najgrubsza = 0.499 * x;
    if (przyGrubosci(eps, najgrubsza) < 0) break;
    const td = zero((t) => przyGrubosci(eps, t), 1e-3 * x, najgrubsza);
    const { cL, cT, sigma, Ao, A } = stan;
    const epsL = (A / cL - 0.5) * eps;
    const epsT = (A / cT - 0.5) * eps;
    if (Math.max(epsL, epsT) > EPS_SU) break;
    const sc = Math.sqrt(cL * cT);
    krzywa.push({
      T: 2 * Ao * td * sigma * sc, skret: eps / (2 * td * sc), cotTheta: Math.sqrt(cL / cT),
      plynie: epsL >= stal.fyk / Es || epsT >= stalStrzemion.fyk / Es,
    });
  }
  return krzywa;
}

/** (32) i (33): średnie naprężenie w grubości ścianki względem największego, k1. */
function srednieNaprezenie(eps: number, lambda: number): number {
  const epsP = EPS_0 / lambda;
  const e = eps / epsP;
  if (e <= 1) return e - (e * e) / 3;
  const q = 1 / (2 * lambda - 1) ** 2;
  return (1 - q) * (1 - 1 / (3 * e)) + q * e * (1 - e / 3);
}

/** Miejsce zerowe funkcji rosnącej metodą Illinois. Ostatnie wywołanie `f` jest w zwróconym punkcie. */
function zero(f: (v: number) => number, od: number, do_: number): number {
  let [a, b] = [od, do_];
  let [fa, fb] = [f(a), f(b)];
  if (fa >= 0) {
    f(a);
    return a;
  }
  let v = b;
  for (let i = 0; i < 60; i++) {
    v = (a * fb - b * fa) / (fb - fa);
    const fv = f(v);
    if (Math.abs(fv) < 1e-9 || b - a < 1e-12 * b) break;
    if (fv > 0) {
      [b, fb] = [v, fv];
      fa /= 2;
    } else {
      [a, fa] = [v, fv];
      fb /= 2;
    }
  }
  return v;
}

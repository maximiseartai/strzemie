/**
 * Równowaga zarysowanego przekroju: jedno rozwiązanie dla każdego prawa materiałów, od liniowej fazy II po zniszczenie.
 * Przekrój jest płaski po odkształceniu, a beton nie przenosi rozciągania.
 *
 * Wewnątrz modułu: N, mm, MPa. Rozwiązujemy tylko zginanie, które rozciąga dół (moment dodatni).
 * Przekrój przy momencie ujemnym odwraca `odwroc`, więc wzory nie znają strony.
 */
import type { Pasmo } from '../przekroj/geometria.ts';

/** Przekrój tak, jak widzi go równowaga. `Sekcja` razem z `Geometria` zawsze go wyznaczają. */
export interface PrzekrojZelbetowy {
  /** Od spodu do góry. */
  pasma: readonly Pasmo[];
  h: number;
  prety: readonly { y: number; As: number }[];
}

/** Beton ściskany. Skrócenie `e` i naprężenie są tu nieujemne. */
export interface PrawoBetonu {
  s(e: number): number;
  /** Styczna ds/de. */
  ds(e: number): number;
  /** Zapisuje do `cel[0]` całkę s(e) de, a do `cel[1]` całkę s(e)·e de, obie od zera do `e`. */
  calki(e: number, cel: Float64Array): void;
  /** Skrócenie, przy którym beton się miażdży. */
  epsGr: number;
}

export interface PrawoStali {
  s(eps: number): number;
  ds(eps: number): number;
  epsY: number;
  /** Wydłużenie, przy którym pręt się zrywa. */
  epsGr: number;
}

export interface Prawa {
  beton: PrawoBetonu;
  stal: PrawoStali;
}

/** Odkształcenie włókna na wysokości `y` od spodu: `eps0 - kappa·y`, dodatnie = wydłużenie. Krzywizna w 1/mm. */
export interface Plaszczyzna {
  eps0: number;
  kappa: number;
}

export const odksztalcenie = (p: Plaszczyzna, y: number): number => p.eps0 - p.kappa * y;

// --- Prawa materiałów ---

export const betonLiniowy = (E: number): PrawoBetonu => ({
  s: (e) => E * e,
  ds: () => E,
  calki(e, cel) {
    cel[0] = (E * e * e) / 2;
    cel[1] = (E * e * e * e) / 3;
  },
  epsGr: Infinity,
});

export const stalLiniowa = (Es: number): PrawoStali => ({ s: (eps) => Es * eps, ds: () => Es, epsY: Infinity, epsGr: Infinity });

/** Wykres paraboliczno-prostokątny (3.17), (3.18). */
export const betonParabolaProstokat = (fcd: number, epsC2: number, epsCu2: number, n: number): PrawoBetonu => ({
  s: (e) => (e >= epsC2 ? fcd : fcd * (1 - (1 - e / epsC2) ** n)),
  ds: (e) => (e >= epsC2 ? 0 : ((fcd * n) / epsC2) * (1 - e / epsC2) ** (n - 1)),
  calki(e, cel) {
    const u = Math.max(0, 1 - e / epsC2);
    const u1 = u ** (n + 1);
    const a = (1 - u1) / (n + 1);
    cel[0] = fcd * (e - epsC2 * a);
    cel[1] = fcd * ((e * e) / 2 - epsC2 * epsC2 * (a - (1 - u1 * u) / (n + 2)));
  },
  epsGr: epsCu2,
});

/** Węzły i wagi kwadratury Gaussa na odcinku [0, 1]. Osiem węzłów daje tu błąd względny poniżej 1e-8. */
const GAUSS = [
  [0.019855071751231856, 0.05061426814518813], [0.10166676129318664, 0.11119051722668724],
  [0.2372337950418355, 0.15685332293894363], [0.4082826787521751, 0.18134189168918100],
  [0.5917173212478249, 0.18134189168918100], [0.7627662049581645, 0.15685332293894363],
  [0.8983332387068134, 0.11119051722668724], [0.9801449282487681, 0.05061426814518813],
] as const;

/** Wykres nieliniowy (3.14) do analizy konstrukcji, z gałęzią opadającą. Za `epsCu1` naprężenie jest stałe, żeby iteracja miała dokąd wrócić. */
export function betonNieliniowy(fcm: number, Ecm: number, epsC1: number, epsCu1: number): PrawoBetonu {
  const k = (1.05 * Ecm * epsC1) / fcm;
  const naGalezi = (e: number) => {
    const eta = e / epsC1;
    return (fcm * (k * eta - eta * eta)) / (1 + (k - 2) * eta);
  };
  const koncowe = naGalezi(epsCu1);
  return {
    s: (e) => (e >= epsCu1 ? koncowe : naGalezi(e)),
    ds(e) {
      if (e >= epsCu1) return 0;
      const eta = e / epsC1;
      const m = 1 + (k - 2) * eta;
      return ((fcm / epsC1) * (k - 2 * eta - (k - 2) * eta * eta)) / (m * m);
    },
    calki(e, cel) {
      const do_ = Math.min(e, epsCu1);
      let S0 = 0;
      let S1 = 0;
      for (const [t, w] of GAUSS) {
        const s = naGalezi(t * do_) * w;
        S0 += s;
        S1 += s * t;
      }
      const reszta = e - do_;
      cel[0] = S0 * do_ + koncowe * reszta;
      cel[1] = S1 * do_ * do_ + (koncowe * reszta * (e + do_)) / 2;
    },
    epsGr: epsCu1,
  };
}

/** Stal dwuliniowa: sprężyście do `fy`, dalej liniowo do `fu` przy `epsU`. Dla `fu = fy` gałąź jest pozioma. */
export function stalDwuliniowa(Es: number, fy: number, fu: number, epsU: number, epsGr: number): PrawoStali {
  const epsY = fy / Es;
  const Eh = (fu - fy) / (epsU - epsY);
  return {
    s: (eps) => (Math.abs(eps) <= epsY ? Es * eps : Math.sign(eps) * (fy + Eh * (Math.abs(eps) - epsY))),
    ds: (eps) => (Math.abs(eps) <= epsY ? Es : Eh),
    epsY,
    epsGr,
  };
}

// --- Rozwiązanie ---

export interface PunktRownowagi extends Plaszczyzna {
  /** Nmm. */
  M: number;
}

/** Koniec nośności przekroju przez rysę. */
export interface Granica {
  /** Największy moment. */
  szczyt: PunktRownowagi;
  /** Wyczerpanie odkształceń. Przy gałęzi opadającej leży za szczytem. */
  koniec: PunktRownowagi;
  przyczyna: 'beton' | 'stal';
}

export interface Rownowaga {
  /** Stan, w którym przekrój przenosi moment `M` (Nmm), od zera do `granica().szczyt.M`. */
  dlaMomentu(M: number): PunktRownowagi;
  dlaKrzywizny(kappa: number): PunktRownowagi;
  /** Chwila, w której skrajny pręt rozciągany osiąga granicę plastyczności. null = beton miażdży się wcześniej. */
  uplastycznienie(): PunktRownowagi | null;
  /** Tylko dla praw, w których beton ma granicę skrócenia. null = po zarysowaniu nic nie przenosi rozciągania. */
  granica(): Granica | null;
}

/** Dokładność równowagi względem sił w przekroju. */
const TOLERANCJA = 1e-11;
const MAKS_ITERACJI = 80;

/** @param N siła podłużna, dodatnia = rozciąganie, na wysokości h/2. Moment jest liczony względem tego samego punktu. */
export function rownowaga(przekroj: PrzekrojZelbetowy, prawa: Prawa, N = 0): Rownowaga {
  const { pasma, h } = przekroj;
  const { beton, stal } = prawa;
  const warstwy = polaczWarstwy(przekroj.prety);
  const yOdniesienia = h / 2;
  const calki = new Float64Array(2);
  /** Siła, moment i ich pochodne w ostatnio policzonym stanie. `skala` to suma modułów sił, do oceny dokładności. */
  const w = { N: 0, M: 0, Nu: 0, Nk: 0, Mu: 0, Mk: 0, skala: 0 };

  /** Wypadkowe przy eps0 = `u` i krzywiźnie `k > 0`. */
  const policz = (u: number, k: number): void => {
    let F = 0;
    let S = 0;
    let A = 0;
    let B = 0;
    let C = 0;
    let skala = 0;
    for (const { y0, y1, b } of pasma) {
      const e1 = k * y1 - u;
      if (e1 <= 0) continue;
      const e0 = k * y0 - u;
      beton.calki(e1, calki);
      let I0 = calki[0]!;
      let I1 = calki[1]!;
      const s1 = beton.s(e1);
      let s0 = 0;
      let dolny = 0;
      if (e0 > 0) {
        beton.calki(e0, calki);
        I0 -= calki[0]!;
        I1 -= calki[1]!;
        s0 = beton.s(e0);
        dolny = e0;
      }
      const c = b / k;
      const sila = c * I0;
      F -= sila;
      S -= (c / k) * (I1 + u * I0);
      skala += sila;
      // Całki stycznej: ds/de·de = ds, ds/de·e·de przez części.
      const T0 = s1 - s0;
      const T1 = s1 * e1 - s0 * dolny - I0;
      const T2 = s1 * e1 * e1 - s0 * dolny * dolny - 2 * I1;
      A += c * T0;
      B += (c / k) * (T1 + u * T0);
      C += (c / (k * k)) * (T2 + 2 * u * T1 + u * u * T0);
    }
    for (const { y, As } of warstwy) {
      const eps = u - k * y;
      let sigma = stal.s(eps);
      let E = stal.ds(eps);
      if (eps < 0) {
        // Pręt zajmuje miejsce betonu, który już policzyliśmy.
        sigma += beton.s(-eps);
        E -= beton.ds(-eps);
      }
      F += As * sigma;
      S += As * sigma * y;
      skala += Math.abs(As * sigma);
      A += As * E;
      B += As * E * y;
      C += As * E * y * y;
    }
    w.N = F - N;
    w.M = yOdniesienia * F - S;
    w.Nu = A;
    w.Nk = -B;
    w.Mu = yOdniesienia * A - B;
    w.Mk = C - yOdniesienia * B;
    w.skala = skala + Math.abs(N);
  };

  /**
   * Szuka stanu równowagi na prostej (u, k) = (u0 + t·du, k0 + t·dk), gdzie siła zmienia znak między `ujemne` i `dodatnie`.
   * Zostawia w `w` wartości w znalezionym punkcie.
   */
  const naProstej = (u0: number, du: number, k0: number, dk: number, ujemne: number, dodatnie: number, start: number): number => {
    let a = ujemne;
    let b = dodatnie;
    let t = start;
    for (let i = 0; i < MAKS_ITERACJI; i++) {
      policz(u0 + t * du, k0 + t * dk);
      if (Math.abs(w.N) <= TOLERANCJA * w.skala) break;
      if (w.N < 0) a = t;
      else b = t;
      const nastepny = t - w.N / (w.Nu * du + w.Nk * dk);
      const wPrzedziale = (nastepny - a) * (nastepny - b) < 0;
      const nowy = wPrzedziale ? nastepny : (a + b) / 2;
      if (nowy === t) break;
      t = nowy;
    }
    return t;
  };

  const uMin = N < 0 ? -1 : 0;
  /** Położenie osi obojętnej z ostatniego rozwiązania to dobry start następnego. */
  let os = 0.7 * h;
  const uDlaKrzywizny = (k: number): number => {
    const u = naProstej(0, 1, k, 0, uMin, k * h, k * os);
    os = u / k;
    return u;
  };
  const punkt = (u: number, k: number): PunktRownowagi => ({ eps0: u, kappa: k, M: w.M });
  const dlaKrzywizny = (k: number): PunktRownowagi => punkt(uDlaKrzywizny(k), k);
  /** Nachylenie krzywej M(k) w ostatnio znalezionym stanie równowagi. */
  const nachylenie = (): number => w.Mk - (w.Mu * w.Nk) / w.Nu;

  let ostatni = { M: 0, k: 0 };
  let granica: Granica | null | undefined;

  const wyznaczGranice = (): Granica | null => {
    const yPreta = warstwy[0]?.y;
    if (yPreta === undefined) return null;
    const { epsGr } = beton;
    // Górna krawędź na granicy miażdżenia, oś obojętna dowolnie wysoko.
    let kMaks = (2 * epsGr) / h;
    const przyMiazdzeniu = (k: number) => { policz(k * h - epsGr, k); return w.N; };
    while (przyMiazdzeniu(kMaks) < 0) kMaks *= 2;
    let k = naProstej(-epsGr, h, 0, 1, epsGr / (100 * h), kMaks, kMaks / 2);
    let przyczyna: Granica['przyczyna'] = 'beton';
    if (k * (h - yPreta) - epsGr > stal.epsGr) {
      przyczyna = 'stal';
      const kMin = stal.epsGr / (h - yPreta);
      k = naProstej(stal.epsGr, yPreta, 0, 1, k, kMin, kMin * 1.05);
    }
    const koniec = dlaKrzywizny(k);
    if (nachylenie() >= 0) return { szczyt: koniec, koniec, przyczyna };
    let rosnie = 0;
    let maleje = k;
    for (let i = 0; i < 50; i++) {
      const srodek = (rosnie + maleje) / 2;
      uDlaKrzywizny(srodek);
      if (nachylenie() > 0) rosnie = srodek;
      else maleje = srodek;
    }
    const szczyt = dlaKrzywizny(rosnie || maleje);
    return { szczyt, koniec, przyczyna };
  };

  return {
    dlaKrzywizny,
    dlaMomentu(M) {
      if (M === 0) return { eps0: 0, kappa: 0, M: 0 };
      // Krzywa M(k) jest rosnąca i wklęsła, więc Newton z dowolnej strony trafia w rozwiązanie albo zbliża się z lewej.
      let k = ostatni.M > 0 ? (ostatni.k * M) / ostatni.M : 1e-9;
      let lewa = 0;
      let prawa = Infinity;
      let u = 0;
      for (let i = 0; i < MAKS_ITERACJI; i++) {
        u = uDlaKrzywizny(k);
        const brak = M - w.M;
        if (Math.abs(brak) <= 1e-10 * M) break;
        if (brak > 0) lewa = k;
        else prawa = k;
        const nastepna = k + brak / nachylenie();
        const wPrzedziale = nastepna > lewa && nastepna < prawa;
        const nowa = wPrzedziale ? nastepna : prawa === Infinity ? 2 * k : (lewa + prawa) / 2;
        if (nowa === k) break;
        k = nowa;
      }
      ostatni = { M: w.M, k };
      return punkt(u, k);
    },
    uplastycznienie() {
      const yPreta = warstwy[0]?.y;
      const koniec = (granica ??= wyznaczGranice())?.koniec;
      if (yPreta === undefined || !koniec || odksztalcenie(koniec, yPreta) < stal.epsY) return null;
      const kMin = stal.epsY / (h - yPreta);
      const k = naProstej(stal.epsY, yPreta, 0, 1, koniec.kappa * 2 + kMin * 10, kMin, kMin * 1.4);
      return dlaKrzywizny(k);
    },
    granica: () => (granica === undefined ? (granica = wyznaczGranice()) : granica),
  };
}

/** Wypadkowa ściskanego betonu (N, dodatnia) i jej moment względem spodu. Miejsca zajętego przez pręty nie odejmuje. */
export function sciskanyBeton(pasma: readonly Pasmo[], beton: PrawoBetonu, { eps0: u, kappa: k }: Plaszczyzna): { F: number; S: number } {
  const gora = new Float64Array(2);
  const dol = new Float64Array(2);
  let F = 0;
  let S = 0;
  for (const { y0, y1, b } of pasma) {
    beton.calki(Math.max(0, k * y1 - u), gora);
    beton.calki(Math.max(0, k * y0 - u), dol);
    const I0 = gora[0]! - dol[0]!;
    const I1 = gora[1]! - dol[1]!;
    F += (b / k) * I0;
    S += (b / (k * k)) * (I1 + u * I0);
  }
  return { F, S };
}

/** Pręty na jednej wysokości pracują tak samo. Wynik od najniższej warstwy. */
function polaczWarstwy(prety: PrzekrojZelbetowy['prety']): { y: number; As: number }[] {
  const pola = new Map<number, number>();
  for (const { y, As } of prety) pola.set(y, (pola.get(y) ?? 0) + As);
  return [...pola].map(([y, As]) => ({ y, As })).sort((a, b) => a.y - b.y);
}

export const odwroc = ({ pasma, h, prety }: PrzekrojZelbetowy): PrzekrojZelbetowy => ({
  h,
  pasma: pasma.map(({ y0, y1, b }) => ({ y0: h - y1, y1: h - y0, b })).reverse(),
  prety: prety.map(({ y, As }) => ({ y: h - y, As })),
});

/** Przenosi stan przekroju odwróconego na układ przekroju, z którego powstał. */
export const odwrocPlaszczyzne = ({ eps0, kappa }: Plaszczyzna, h: number): Plaszczyzna => ({ eps0: eps0 - kappa * h, kappa: -kappa });

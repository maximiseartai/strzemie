/**
 * Najlepsze przewidywanie ścinania dla prawdziwej belki o średnich wytrzymałościach, bez zapasów normy. N, mm, MPa.
 *
 * Bez strzemion: średnia geometryczna trzech wzorów, każdy z innym opisem wpływu wysokości belki. Mylą się na różnych belkach,
 * więc ich średnia myli się mniej niż każdy z osobna. Żadna stała nie jest dopasowana, a wagi są równe.
 *   1. EN 1992-1-1:2023, wzory (8.20), (8.27) do (8.30), z γ_V = 1: szerokość rysy i uziarnienie.
 *      https://github.com/Blueprints-org/blueprints (FprEN 1992-1-1:2023, rozdz. 8.2)
 *   2. J. Niwa i in. 1986, rozciąganie ukośne, za wzorem (4) w https://eprints.lib.hokudai.ac.jp/repo/huscap/all/54300/easec13-C-6-2.pdf
 *   3. Z. P. Bažant, Q. Yu 2005, mechanika pękania, z μ = 13,3 dla wartości średniej, za wzorem (6) w
 *      https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9146404/
 * Siła blisko podpory idzie do niej krzyżulcem betonowym, a decyduje większa z dwóch nośności, Tanabe i in. 2000, za wzorami (4) i (5)
 *   tamże. Krzyżulec to znów średnia geometryczna trzech wzorów z równymi wagami i bez dopasowanych stałych:
 *   1. J. Niwa 1983, wzór (5) tamże: szerokość podpory.
 *   2. G. Russo, R. Venir, M. Pauletta 2005, ACI Structural Journal 102(3) 429-437, https://doi.org/10.14359/14414: wysokość strefy ściskanej.
 *      Współczynnik 0,76 dla wartości średniej podaję za https://www.researchgate.net/publication/381706526 (oryginału nie otwierałem).
 *   3. Z. P. Bažant, H.-H. Sun 1987, wzór (3), http://www.civil.northwestern.edu/people/bazant/PDFs/Papers/216.pdf: wysokość belki i uziarnienie.
 *   Strzemiona między siłą a podporą dokładają (6.19) razy udział (2a/z - 1)/3 z CEB-FIP Model Code 1990, za
 *   https://www.researchgate.net/publication/285864139_Investigation_of_load-transfer_mechanisms_in_deep_beams_and_corbels
 * Ze strzemionami: uproszczona teoria zmodyfikowanego pola ściskanego, SMCFT, wzory (18), (22), (27), (28) i granica 0,25·fc.
 *   E. C. Bentz, F. J. Vecchio, M. P. Collins, ACI Structural Journal 103 (2006) 614-624,
 *   http://www.vectoranalysisgroup.com/journal_publications/jp58.pdf
 * Odkształcenie podłużne i ramię d_v dla belki: CSA A23.3-04, wzór (11-13), za ACI 445.1R-12, rozdz. 9.5.
 *   Rozstaw rys 300 mm dopiero od minimalnych strzemion: CSA A23.3-04, 11.3.6.4. Poniżej przechodzi liniowo w rozstaw bez strzemion.
 *
 * Wybór z trzech modeli na 839 belkach bez strzemion i 50 ze strzemionami opisuje weryfikacja/laboratorium/modele-scinania.ts.
 */
import { zaokraglijX, type Model, type Sekcja } from '../model.ts';
import { silaPrzyPodporach } from '../sgn/przypodporze.ts';
import { polePasa } from '../sgn/skrecanie.ts';
import { polePretow, przeciwna, stosunek, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import type { StanScinania } from '../sgu/kratownica.ts';
import { niosace } from '../podpory.ts';
import { usztywnij } from '../statyka/belka.ts';
import { ostatniaStacja, pierwszaStacja, podzialZginania, type Podzial } from '../statyka/uklad.ts';
import { przygotujZgodnosc, uzgodnij } from '../statyka/zgodnosc.ts';
import type { SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { polaczVT } from './laczenie.ts';
import type { PrawoSkrecania } from './skrecanie.ts';

/** Największe odkształcenie podłużne, dla którego teoria ma sens: pręty już płyną. */
const EPS_X_MAX = 0.003;

/** Jeden przekrój ze ścinaniem. Siły w N i Nmm, bez znaku. */
export interface PrzekrojScinany {
  bw: number;
  h: number;
  d: number;
  /** Pręty rozciągane. */
  As: number;
  fy: number;
  Es: number;
  fcm: number;
  /** Największe ziarno kruszywa. */
  kruszywo: number;
  /** Pole ramion na milimetr belki razy granica plastyczności, N/mm. 0 = bez strzemion. */
  strzemiona: number;
  /** Odstęp strzemion. */
  rozstaw: number;
}

/** Ramię sił przy ścinaniu wg CSA A23.3. */
const ramie = ({ d, h }: PrzekrojScinany): number => Math.max(0.9 * d, 0.72 * h);

/** Nośność belki bez strzemion, N. Rysa ukośna przecina ją przy sile `V` i momencie `M`. */
export function nosnoscBetonu(p: PrzekrojScinany, V: number, M: number): number {
  // M/V w przekroju krytycznym, który leży d przed siłą. (8.30): bliżej niż d już nie maleje.
  const acs = Math.max(V > 0 ? M / V : Infinity, p.d);

  return sredniaWzorow(p, acs, acs + p.d);
}

/**
 * Siła, od której między siłą skupioną a bliską podporą powstaje rysa ukośna, N. Krzyżulec ściskany zaczyna nieść dopiero po niej.
 * @param a odległość siły od osi podpory, mm
 */
const rysaPrzyPodporze = (p: PrzekrojScinany, a: number): number => sredniaWzorow(p, Math.max(a - p.d, p.d), Math.max(a, p.d));

/** @param acs ramię M/V w przekroju krytycznym @param a odległość siły od podpory, mm */
function sredniaWzorow({ bw, d, As, fy, fcm, kruszywo }: PrzekrojScinany, acs: number, a: number): number {
  const ddg = Math.min(40, 16 + kruszywo * Math.min(1, 60 / fcm) ** 2);
  // (8.30): blisko podpory obciążenie schodzi do niej wprost, więc belka zachowuje się jak niższa.
  const av = acs < 4 * d ? Math.sqrt((acs / 4) * d) : d;
  const tau = 0.66 * Math.cbrt(((100 * As) / (bw * d)) * fcm * (ddg / av));
  const tauMin = 11 * Math.sqrt((fcm / fy) * (ddg / d));
  const ro = As / (bw * d);

  return Math.cbrt(Math.max(tau, tauMin) * 0.9 * rozciaganieUkosne(ro, fcm, d, d / a) * mechanikaPekania(ro, fcm, d, d / a, kruszywo)) * bw * d;
}

/** Niwa i in. 1986, MPa. */
const rozciaganieUkosne = (ro: number, fcm: number, d: number, dDoA: number): number =>
  0.2 * Math.cbrt(100 * ro * fcm) * (1000 / d) ** 0.25 * (0.75 + 1.4 * dDoA);

/** Jeden MPa w psi i jeden cal w mm. */
const PSI = 145.04;

const CAL = 25.4;

/** Bažant i Yu 2005, MPa. Wzór jest w calach i psi. */
function mechanikaPekania(ro: number, fcm: number, d: number, dDoA: number, kruszywo: number): number {
  const d0 = 3800 * Math.sqrt(kruszywo / CAL) * (fcm * PSI) ** (-2 / 3);

  return (13.3 * ro ** 0.375 * (1 + dDoA) * Math.sqrt((fcm * PSI) / (1 + d / CAL / d0))) / PSI;
}

/** Szerokość podpory, gdy projekt jej nie podaje, mm: mediana płytek w badaniach krótkich belek, 150 mm i trzecia część d. */
const plytka = (szerokosc: number, d: number): number => (szerokosc > 0 ? szerokosc : Math.min(150, d / 3));

/**
 * Nośność ukośnego krzyżulca betonu między siłą a podporą, N, gdy belka ma już rysę ukośną. Im bardziej płaski krzyżulec, tym jest węższy
 * i tym mniejszą część siły niesie w pionie.
 * @param a odległość siły od osi podpory, mm
 */
export function nosnoscKrzyzulca(p: PrzekrojScinany, a: number, szerokoscPodpory: number): number {
  const { bw, d, As, fcm, kruszywo } = p;
  const ro = As / (bw * d);
  const aDoD = a / d;
  const niwa = (0.24 * fcm ** (2 / 3) * (1 + Math.sqrt(100 * ro)) * (1 + (3.33 * plytka(szerokoscPodpory, d)) / d)) / (1 + aDoD ** 2);

  return Math.cbrt(niwa * strefaSciskana(p, ro, aDoD) * mechanikaPekaniaLuku(ro, fcm, d, aDoD, kruszywo)) * bw * d;
}

/** Russo i in. 2005, MPa: krzyżulec tak szeroki jak strefa ściskana. Mocny beton słabnie w nim szybciej, niż rośnie jego wytrzymałość. */
function strefaSciskana({ Es, fcm }: PrzekrojScinany, ro: number, aDoD: number): number {
  const nRo = (Es / (22_000 * (fcm / 10) ** 0.3)) * ro;
  const k = Math.sqrt(nRo ** 2 + 2 * nRo) - nRo;
  const f = Math.min(fcm, 105) / 105;
  const oslabienie = 0.74 * f ** 3 - 1.28 * f ** 2 + 0.22 * f + 0.87;

  return (0.76 * k * oslabienie * fcm) / Math.sqrt(1 + (aDoD / 0.9) ** 2);
}

/** Bažant i Sun 1987, MPa. Wzór jest w calach i psi. */
function mechanikaPekaniaLuku(ro: number, fcm: number, d: number, aDoD: number, kruszywo: number): number {
  const ziarno = kruszywo / CAL;

  return (6.5 * Math.cbrt(ro) * (1 + Math.sqrt(0.2 / ziarno)) * (Math.sqrt(fcm * PSI) + 3000 * Math.sqrt(ro / aDoD ** 5))) / Math.sqrt(1 + d / kruszywo / 25) / PSI;
}

/**
 * Ile do krzyżulca dokładają strzemiona, N. Pracują te ze środkowych trzech czwartych odcinka między podporą a siłą, (6.19),
 * i tym słabiej, im bardziej stromy jest krzyżulec: przy a = z/2 wcale, a od a = 2z w pełni.
 */
function strzemionaPrzyKrzyzulcu({ d, strzemiona, rozstaw }: PrzekrojScinany, a: number, szerokoscPodpory: number): number {
  const z = 0.9 * d;
  const odcinek = Math.min(0.75 * Math.max(a - plytka(szerokoscPodpory, d), 0.5 * d), z);

  return rozstaw > odcinek ? 0 : Math.min(1, Math.max(0, ((2 * a) / z - 1) / 3)) * strzemiona * odcinek;
}

/**
 * Jaka część krzyżulca działa. Do a = 2d cały. Od 2,5d rysa ukośna przecina go, zanim się wykształci, i belka zachowuje się jak długa.
 * Norma w 6.2.2(6) stawia granicę przy 2d mierzonym między krawędziami płytek, czyli przy 2,3 do 2,5d między osiami.
 */
const udzialKrzyzulca = (a: number, d: number): number => Math.min(1, Math.max(0, (2.5 - a / d) / 0.5));

export interface PoleSciskane {
  /** Udział betonu, N. */
  Vc: number;
  /** Udział płynących strzemion, N. */
  Vs: number;
  /** Zmiażdżenie ukośnych pasm betonu, N. */
  Vmax: number;
  cotTheta: number;
}

/** SMCFT dla przekroju pod siłami `V` i `M`. Większy moment wydłuża pręty, otwiera rysy i zmniejsza oba udziały. */
export function poleSciskane(p: PrzekrojScinany, V: number, M: number): PoleSciskane {
  const { bw, As, Es, fcm, kruszywo, strzemiona, rozstaw } = p;
  const dv = ramie(p);
  const epsX = Math.min((Math.max(M / dv, V) + V) / (2 * Es * As), EPS_X_MAX);
  // Rozstaw rys ukośnych. W betonie ponad 70 MPa rysy przecinają ziarna. Strzemiona zagęszczają rysy do 300 mm, gdy jest ich co najmniej
  // tyle, ile każe (9.5N). Gdy jest ich mniej, działają częściowo, a wysoka belka zachowuje się podobnie jak belka bez strzemion.
  const bezStrzemion = (35 * dv) / ((fcm > 70 ? 0 : kruszywo) + 16);
  const minimalne = Math.min(1, strzemiona / (0.08 * Math.sqrt(Math.max(0, fcm - 8)) * bw));
  const sxe = strzemiona > 0 ? 300 + Math.max(0, bezStrzemion - 300) * (1 - minimalne) : bezStrzemion;
  const beta = (0.4 / (1 + 1500 * epsX)) * (1300 / (1000 + sxe));
  const theta = Math.min((29 + 7000 * epsX) * (0.88 + sxe / 2500), 75);
  const cotTheta = 1 / Math.tan((theta * Math.PI) / 180);
  // Rysa o rzucie d_v·cotθ, która nie przecina żadnego strzemienia, nie ma co jej zszyć: research/08, W15.
  const Vs = rozstaw > dv * cotTheta ? 0 : strzemiona * dv * cotTheta;

  return { Vc: beta * Math.sqrt(fcm) * bw * dv, Vs, Vmax: 0.25 * fcm * bw * dv, cotTheta };
}

const razyNosnosc = ({ Vc, Vs, Vmax, cotTheta }: PoleSciskane, razy: number): PoleSciskane => ({ Vc: razy * Vc, Vs: razy * Vs, Vmax: razy * Vmax, cotTheta });

/**
 * Sztywność belki na odkształcenie postaciowe, N. Po rysie ukośnej zostaje z niej tyle, ile dają strzemiona i pasma betonu:
 * Simplified Evaluation of Shear Stiffness Degradation of Diagonally Cracked Reinforced Concrete Beams, Materials 16 (2023),
 * wzory (3), (14) i (15), https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10342483/. Bez strzemion wzory nie obowiązują.
 */
function sztywnoscScinania(p: PrzekrojScinany, Ec: number, fyw: number, V: number, Vrysy: number, V_R: number): number {
  const Av = (5 / 6) * p.bw * p.h;
  const Ke = (Ec / 2.4) * Av;

  if (V <= Vrysy || p.strzemiona === 0) return Ke;
  const n = p.Es / Ec;
  const roV = p.strzemiona / (fyw * p.bw);
  const roS = p.As / (p.bw * p.d);
  const tan4 = (1 + 1 / (4 * n * roS)) / (1 + 1 / (n * roV));
  const cot2 = 1 / Math.sqrt(tan4);
  const Ku = ((n * roV * cot2) / (1 + n * roV * (1 + cot2) ** 2)) * Ec * Av;
  const zapas = V_R > Vrysy ? Math.max(0, (V_R - V) / (V_R - Vrysy)) : 0;

  return Math.min(Ke, Ku + zapas ** 3 * (Ke - Ku));
}

/** Ugięcie od odkształceń postaciowych, mm. Na podporach zero, a między nimi belka może się swobodnie obrócić. */
export function ugiecieOdScinania(model: Model, gamma: Tablica): Tablica {
  const { x } = model;
  const w = new Float64Array(x.length);
  const podzial = podzialZginania(model);

  if (!podzial.ok) return w;

  if (podzial.wartosc.ogolny) return odScinaniaZPrzegubami(model, gamma, podzial.wartosc);

  for (const o of podzial.wartosc.odcinki) {
    for (let i = o.od; i < o.do; i++) w[i + 1] = w[i]! + ((x[i + 1]! - x[i]!) * (gamma[i]! + gamma[i + 1]!)) / 2 * 1000;
    const koniec = w[o.do]!;

    for (let i = o.od; i <= o.do; i++) {
      if (o.rodzaj === 'wspornikLewy') w[i]! -= koniec;

      if (o.rodzaj === 'przeslo') w[i]! -= (koniec * (x[i]! - x[o.od]!)) / o.dlugosc;
    }
  }

  return w;
}

/**
 * To samo w belce z przegubami, łyżwami albo sprężynami. Przegub i łyżwa przesuwają się razem z częściami, które łączą, więc ich ugięcie
 * trzeba dopiero znaleźć. Podpory sprężyste ugięły się już od reakcji, więc tutaj stoją.
 */
function odScinaniaZPrzegubami({ x }: Model, gamma: Tablica, podzial: Podzial): Tablica {
  const n = x.length;
  const [w, narasta, zera] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];

  const przesuniecia = Float64Array.from(podzial.odcinki, (o) => {
    for (let i = o.od; i < o.do; i++) narasta[i + 1] = narasta[i]! + ((x[i + 1]! - x[i]!) * (gamma[i]! + gamma[i + 1]!)) / 2;

    return narasta[o.do]!;
  });

  uzgodnij(przygotujZgodnosc(usztywnij(podzial), { x, podatnosc: new Float64Array(n).fill(1), naScinanie: 0 }), {
    M: new Float64Array(n), V: new Float64Array(n), qa: zera, qb: zera, wymuszona: 0,
    momentyKoncow: new Float64Array(2 * podzial.odcinki.length), osiadania: new Float64Array(podzial.wezly.length), przesuniecia,
  }, w);

  return w.map((v, i) => (v + narasta[i]!) * 1000);
}

/**
 * Stan ścinania i skręcania wzdłuż belki. Interfejs jest ten sam co w `sgu/kratownica.ts`, więc próba nie wie, który model liczy.
 * @param skrecanie prawo skręcania sekcji. Wołane tylko tam, gdzie belka się skręca.
 */
export function przygotujScinanie(model: Model, skrecanie: (sekcja: number) => PrawoSkrecania, nosnoscRazy = 1) {
  const { x, sekcje, sekcjaStacji, geometria: { bw, h, otwor }, beton: { fcm, Ecm }, stal, stalStrzemion } = model;
  const n = x.length;
  const gotowe = sekcje.map((s) => przygotujSekcje(model, s));
  const wysokosci = gotowe.map((s) => s.d);
  const krytyczne = przekrojeKrytyczne(model, wysokosci);
  const luki = znajdzLuki(model, wysokosci);

  return ({ M, V, T }: SilyWewnetrzne, nosnoscM: (stacja: number) => number): StanScinania => {
    const nowa = () => new Float64Array(n);

    const wynik: StanScinania = {
      zarysowanie: nowa(), strzemiona: nowa(), pasma: nowa(), kratownica: nowa(), odSkrecania: nowa(), sigma: nowa(),
      cotTheta: nowa().fill(1), krytyczny: krytyczne,
    };

    const gamma = nowa();
    wynik.gamma = gamma;
    const przyPodporach = silaPrzyPodporach(model, { Vmin: V, Vmax: V, Mmin: M, Mmax: M, Tmin: T, Tmax: T }, wysokosci);

    for (let i = 0; i < n; i++) {
      const s = gotowe[sekcjaStacji[i]!]!;

      if (!s.sekcja.strzemiona) wynik.sigma[i] = NaN;
      const k = krytyczne[i]!;
      const strona = s.zPretami(M[k]! < 0 ? 'gora' : 'dol');

      if (!strona) continue;
      const Vrysujaca = przyPodporach.wOdleglosciD[i]! * 1e3;
      const Vpelna = przyPodporach.pelna[i]! * 1e3;
      const Ti = Math.abs(T[i]!);

      if (Vrysujaca === 0 && Vpelna === 0 && Ti === 0) continue;

      const p = s.przekroj[strona]!;
      const Mk = Math.abs(M[k]!) * 1e6;
      const Vk = Math.abs(V[k]!) * 1e3;
      const Vbeton = nosnoscRazy * nosnoscBetonu(p, Vk, Mk);
      const pole = razyNosnosc(poleSciskane(p, Vrysujaca, Mk), nosnoscRazy);
      // Rzadkie strzemiona, które rysa omija, nie osłabiają belki: niesie wtedy tyle, co bez nich.
      const przekroju = pole.Vs === 0 ? Vbeton : Math.max(Vbeton, Math.min(pole.Vc + pole.Vs, pole.Vmax));
      // Siła blisko podpory: rysa powstaje od pełnej siły, a przekrój niszczy dopiero ta, której nie przejął krzyżulec.
      let Vi = Vrysujaca;
      let Vrysy = Vbeton;

      for (const luk of luki) {
        if (i < luk.od || i > luk.do) continue;
        const udzial = udzialKrzyzulca(luk.a, p.d);
        const krzyzulca = udzial * Math.min(nosnoscRazy * (nosnoscKrzyzulca(p, luk.a, luk.szerokosc) + strzemionaPrzyKrzyzulcu(p, luk.a, luk.szerokosc)), pole.Vmax) + (1 - udzial) * przekroju;
        Vi = Math.max(0, Vi - (1 - przekroju / Math.max(przekroju, krzyzulca)) * silaLuku(luk, V));
        Vrysy = Math.max(Vrysy, nosnoscRazy * rysaPrzyPodporze(p, luk.a));
      }

      const prawo = Ti > 0 ? skrecanie(sekcjaStacji[i]!) : null;
      const odT = prawo ? Ti / prawo.Tcr : 0;
      wynik.odSkrecania[i] = odT;
      wynik.zarysowanie[i] = Vrysujaca / Vrysy + odT;
      wynik.cotTheta[i] = pole.cotTheta;
      const odksztalcenie = (V_R: number) => (V[i]! * 1e3) / sztywnoscScinania(p, Ecm, stalStrzemion.fyk, Vrysujaca, Vrysy, V_R);

      if (p.strzemiona === 0) {
        wynik.strzemiona[i] = Infinity;
        wynik.kratownica[i] = Vi / Vbeton + odT;
        gamma[i] = odksztalcenie(Vbeton);
        continue;
      }

      const doT = prawo ? Ti / nosnoscZeZginaniem(prawo, M[i]!, nosnoscM(i), s.pasy, stal.fyk, p.d) : 0;

      if (prawo && doT > Vi / pole.Vmax) wynik.cotTheta[i] = prawo.cotTheta;
      wynik.pasma[i] = polaczVT(Vpelna / pole.Vmax, prawo?.plynie === false ? doT : 0, otwor !== null);
      wynik.kratownica[i] = Math.max(polaczVT(Vi / przekroju, doT, otwor !== null), wynik.pasma[i]!);
      wynik.strzemiona[i] = stosunek(Vi - pole.Vc, pole.Vs) + (prawo?.plynie === false ? 0 : doT);
      gamma[i] = odksztalcenie(przekroju);

      if (wynik.zarysowanie[i]! > 1) wynik.sigma[i] = stalStrzemion.fyk * Math.min(1, wynik.strzemiona[i]!);
    }

    return wynik;
  };

  function przygotujSekcje(m: Model, sekcja: Sekcja) {
    const s = sekcja.strzemiona;

    const strony = (['dol', 'gora'] as const).map((strona) => {
      const d = wysokoscUzyteczna(m, sekcja, strona);

      const p: PrzekrojScinany = {
        bw, h, d, As: polePretow(m, sekcja, strona), fy: stal.fyk, Es: stal.Es, fcm, kruszywo: m.projekt.materialy.kruszywo,
        strzemiona: s ? (s.Asw / s.rozstaw) * stalStrzemion.fyk : 0, rozstaw: s?.rozstaw ?? Infinity,
      };

      return [strona, d > 0 ? p : null] as const;
    });

    const przekroj = Object.fromEntries(strony) as Record<Strona, PrzekrojScinany | null>;
    const niezerowe = strony.flatMap(([, p]) => (p ? [p.d] : []));

    return {
      sekcja, przekroj,
      d: niezerowe.length > 0 ? Math.min(...niezerowe) : 0,
      pasy: { dol: polePasa(m, sekcja, 'dol'), gora: polePasa(m, sekcja, 'gora') },
      /** Strona rozciągana, a gdy nie ma na niej prętów, przeciwna. null = przekrój bez głównych prętów. */
      zPretami: (strona: Strona): Strona | null => (przekroj[strona] ? strona : przekroj[przeciwna(strona)] ? przeciwna(strona) : null),
    };
  }
}

/**
 * Nośność na skręcanie, gdy część prętów zajmuje zginanie, kNm. Kratownica z płynącym zbrojeniem niesie moment proporcjonalny
 * do pierwiastka z siły podłużnej, T² ~ (Al·fy)·(At·fyt/s), a o niej decyduje pas, w którym zostało jej mniej.
 * Zginanie zabiera ją pasowi rozciąganemu, a ściskanemu dokłada.
 */
function nosnoscZeZginaniem(prawo: PrawoSkrecania, M: number, MR: number, pasy: Record<Strona, number>, fy: number, d: number): number {
  const rozciagany: Strona = M < 0 ? 'gora' : 'dol';
  const pelna = Math.min(pasy.dol, pasy.gora) * fy;

  const wolne = Math.min(
    pasy[rozciagany] * fy * Math.max(0, 1 - Math.abs(M) / MR),
    pasy[przeciwna(rozciagany)] * fy + (Math.abs(M) * 1e6) / (0.9 * d),
  );

  return prawo.TR * Math.sqrt(Math.min(1, stosunek(wolne, pelna)));
}

/** Siła skupiona bliżej niż 2,5d od podpory. Część siły poprzecznej między nimi schodzi do podpory ukośnym łukiem betonu. */
interface Luk {
  od: number;
  do: number;
  /** Stacje po obu stronach siły: bliżej podpory i dalej. */
  blizej: number;
  dalej: number;
  /** 1, gdy podpora stoi po lewej stronie siły, a -1, gdy po prawej. */
  znak: 1 | -1;
  /** Odległość siły od osi podpory i szerokość podpory, mm. */
  a: number;
  szerokosc: number;
}

function znajdzLuki({ x, sekcjaStacji, projekt }: Model, wysokosci: readonly number[]): Luk[] {
  const luki: Luk[] = [];
  const podpory = niosace(projekt.belka.podpory);

  for (const a of silySkupione(projekt)) {
    for (const p of podpory) {
      const os = zaokraglijX(p.x);
      const znak = os < a ? 1 : -1;
      const miedzy = [...podpory, ...(projekt.belka.przeguby ?? []).filter((g) => g.zwalnia.pion)].some((q) => (zaokraglijX(q.x) - os) * znak > 0 && (a - zaokraglijX(q.x)) * znak >= 0);
      const [lewa, prawa] = [pierwszaStacja(x, a), ostatniaStacja(x, a)];

      if (os === a || miedzy || lewa === prawa) continue;
      const odOsi = Math.abs(a - os) * 1000;

      if (udzialKrzyzulca(odOsi, wysokosci[sekcjaStacji[lewa]!]!) === 0) continue;
      luki.push({
        ...(znak > 0 ? { od: ostatniaStacja(x, os), do: lewa, blizej: lewa, dalej: prawa } : { od: prawa, do: pierwszaStacja(x, os), blizej: prawa, dalej: lewa }),
        znak, a: odOsi, szerokosc: p.szerokosc,
      });
    }
  }

  return luki;
}

/** Siła w krzyżulcu, N: tylko to, co przyszło z jego siły skupionej, a nie z dalszej części belki. */
const silaLuku = ({ znak, blizej, dalej }: Luk, V: Tablica): number => Math.max(0, znak * V[blizej]! - Math.max(0, znak * V[dalej]!)) * 1e3;

const silySkupione = ({ obciazenia, belka }: Model['projekt']): number[] =>
  obciazenia.flatMap((o) => (o.rodzaj === 'sila' ? [o.x] : o.rodzaj === 'pojazd' ? o.osie.map((os) => o.x + os.dx) : []))
    .map(zaokraglijX).filter((a) => a >= 0 && a <= zaokraglijX(belka.dlugosc));

/**
 * Stacja, z której bierzemy moment do oceny ścinania. Bliżej niż d od siły skupionej albo podpory nacisk zamyka rysę ukośną,
 * więc miarodajny jest przekrój w odległości d, a między siłami bliższymi niż 2d ten w połowie.
 * Tak liczą swoje belki autorzy teorii: https://www.concrete.org/publications/getarticle.aspx?m=icap&pubid=51685197
 */
function przekrojeKrytyczne({ x, sekcjaStacji, projekt }: Model, wysokosci: readonly number[]): Uint16Array {
  const n = x.length;
  const wynik = Uint16Array.from(x, (_, i) => i);
  const granice = [...new Set([...niosace(projekt.belka.podpory).map((p) => zaokraglijX(p.x)), ...silySkupione(projekt)])].sort((a, b) => a - b);

  for (let k = 0; k <= granice.length; k++) {
    const lewa = granice[k - 1] ?? -Infinity;
    const prawa = granice[k] ?? Infinity;
    const a = k === 0 ? 0 : ostatniaStacja(x, lewa);
    const b = k === granice.length ? n - 1 : pierwszaStacja(x, prawa);
    const zaKoncemBelki = k === granice.length && a === n - 1;

    if (zaKoncemBelki) continue;

    for (let i = a; i <= b; i++) {
      const d = wysokosci[sekcjaStacji[i]!]! / 1000;
      const cel = lewa + d > prawa - d ? (lewa + prawa) / 2 : Math.min(Math.max(x[i]!, lewa + d), prawa - d);
      let j = i;

      while (j < b && Math.abs(x[j + 1]! - cel) < Math.abs(x[j]! - cel)) j++;

      while (j > a && Math.abs(x[j - 1]! - cel) < Math.abs(x[j]! - cel)) j--;
      wynik[i] = j;
    }
  }

  return wynik;
}

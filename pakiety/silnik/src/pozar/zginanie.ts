/**
 * Nośność na zginanie w pożarze. Podstawa to metoda komórkowa wg 4.2.4 i 6.1: beton sumujemy komórka po komórce,
 * każdą z wytrzymałością, która została jej w tej temperaturze, a każdy pręt z jego własną.
 *
 * Metoda komórkowa zakłada, że pręty zdążą się wydłużyć o 2%. W mocno zbrojonej belce beton miażdży się wcześniej,
 * więc tam pilnujemy także odkształceń: przekrój zostaje płaski, a beton i stal rozszerzają się od ciepła.
 */
import { tex, type Strona } from '../sgn/wspolne.ts';
import type { Krok, Tablica } from '../wyniki.ts';
import { EPS_C1, EPS_CU1, odczytaj, prawoStali, wydluzenieBetonu, wydluzenieStali } from './materialy.ts';
import type { PoleTemperatury } from './pole.ts';
import { betonWOgniu, czyRozciagany, IZOTERMA, zsumujBeton, type Pret, type PrzekrojWOgniu, type SumaBetonu } from './przekroj.ts';
import { pl, zKropka } from '../zapis.ts';

export interface NosnoscZginaniaWOgniu {
  /** kNm. */
  MRd: number;
  /** Siła w prętach rozciąganych, kN. */
  F: number;
  /** Od krawędzi ściskanej do środka tej siły, mm. */
  d: number;
  /** Ile betonu od krawędzi ściskanej potrzeba, żeby zrównoważyć pręty, mm. */
  x: number;
  /** Ramię sił, mm. */
  z: number;
  /** O ile zmniejsza nośność warunek odkształceń. 1 = nie zmniejsza. */
  redukcja: number;
}

const BRAK: NosnoscZginaniaWOgniu = { MRd: 0, F: 0, d: 0, x: 0, z: 0, redukcja: 1 };

/** Równowaga prętów z blokiem betonu. @param F siła w prętach, N  @param ys środek tej siły od spodu, mm */
function zrownowaz({ y }: PoleTemperatury, { A, S }: SumaBetonu, klatka: number, strona: Strona, F: number, ys: number, fck: number) {
  const od = klatka * y.length;
  const ostatni = y.length - 1;
  const [Acale, Scale] = [A[od + ostatni]!, S[od + ostatni]!];
  /** Pole i moment statyczny betonu poniżej linii, do której sięga pole `c`. */
  const doPola = (c: number) => {
    let [a, b] = [0, ostatni];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (A[od + m]! <= c) a = m;
      else b = m;
    }
    const wiersz = A[od + b]! - A[od + a]!;
    const u = wiersz > 0 ? Math.min(1, (c - A[od + a]!) / wiersz) : 0;
    const dy = y[b]! - y[a]!;
    return { yc: y[a]! + u * dy, Sc: S[od + a]! + (c - A[od + a]!) * (y[a]! + (u * dy) / 2) };
  };
  // Beton leżący za środkiem prętów nie może ich równoważyć. Gdy to za mało, decyduje beton, a pręty nie są w pełni wykorzystane.
  let j = 0;
  while (j < ostatni - 1 && y[j + 1]! < ys) j++;
  const Aprety = A[od + j]! + ((A[od + j + 1]! - A[od + j]!) * (ys - y[j]!)) / (y[j + 1]! - y[j]!);
  const dostepne = strona === 'dol' ? Acale - Aprety : Aprety;
  const potrzebne = Math.min(F / fck, Math.max(0, dostepne));
  if (potrzebne <= 0) return { Fc: 0, yBetonu: ys, x: 0 };
  const { yc, Sc } = doPola(strona === 'dol' ? Acale - potrzebne : potrzebne);
  return strona === 'dol'
    ? { Fc: potrzebne * fck, yBetonu: (Scale - Sc) / potrzebne, x: y[ostatni]! - yc }
    : { Fc: potrzebne * fck, yBetonu: Sc / potrzebne, x: yc };
}

type Prety = readonly Pret[];

/** Pręt rozciągany: jego położenie, siła na zimno (N) i część, która z niej zostaje w każdej klatce. */
interface PretRozciagany {
  pret: Pret;
  y: number;
  F0: number;
  reszta: Tablica;
}

/** Liczą się pręty z rozciąganej połowy przekroju. Ściskanych nie dodajemy, co jest po bezpiecznej stronie. */
const rozciagane = (o: PrzekrojWOgniu, prety: Prety, strona: Strona): PretRozciagany[] =>
  prety.filter(czyRozciagany(o.model.geometria.h, strona)).map((p) => ({ pret: p, y: p.y, F0: p.As * o.model.stal.fyk, reszta: o.pret(p).reszta }));

/** Metoda komórkowa w jednej klatce. */
function komorkowa(o: PrzekrojWOgniu, beton: SumaBetonu, prety: readonly PretRozciagany[], strona: Strona, klatka: number): NosnoscZginaniaWOgniu {
  let F = 0;
  let Fy = 0;
  for (const p of prety) {
    const f = p.F0 * p.reszta[klatka]!;
    F += f;
    Fy += f * p.y;
  }
  if (F === 0) return BRAK;
  const ys = Fy / F;
  const { Fc, yBetonu, x } = zrownowaz(o.pole, beton, klatka, strona, F, ys, o.model.beton.fck);
  const z = Math.abs(yBetonu - ys);
  return { MRd: (Fc * z) / 1e6, F: F / 1e3, d: strona === 'dol' ? o.model.geometria.h - ys : ys, x, z, redukcja: 1 };
}

/** Nośność w każdej klatce, kNm. @param redukcja z `redukcjaOdksztalcen` dla przekroju z pełnymi prętami */
export function przebiegZginania(o: PrzekrojWOgniu, prety: Prety, strona: Strona, redukcja: Tablica | null): Tablica {
  const beton = betonWOgniu(o);
  const lista = rozciagane(o, prety, strona);
  return Float64Array.from(o.pole.czasy, (_, klatka) => komorkowa(o, beton, lista, strona, klatka).MRd * (redukcja?.[klatka] ?? 1));
}

/**
 * Nośność w jednej klatce razem ze śladem. Ta sama droga co w `przebiegZginania`.
 * @param pelne pręty tej sekcji, gdy `prety` są w tym miejscu dopiero częściowo zakotwione
 */
export function nosnoscZginania(o: PrzekrojWOgniu, prety: Prety, strona: Strona, klatka: number, slad?: Krok[], pelne = prety): NosnoscZginaniaWOgniu {
  const lista = rozciagane(o, prety, strona);
  const n = komorkowa(o, betonWOgniu(o), lista, strona, klatka);
  const redukcja = redukcjaOdksztalcen(o, pelne, strona)?.[klatka] ?? 1;
  const wynik = { ...n, MRd: n.MRd * redukcja, redukcja };
  if (slad) zapiszSlad(o, lista, prety, strona, klatka, wynik, slad);
  return wynik;
}

/** Nośność metodą izotermy 500°C, załącznik B.1: gorętszy beton odpada, chłodniejszy ma pełną wytrzymałość. Wartość kontrolna. */
export function nosnoscIzotermy(o: PrzekrojWOgniu, prety: Prety, strona: Strona, klatka: number): NosnoscZginaniaWOgniu {
  const beton = zsumujBeton(o.pole, (T) => (T <= IZOTERMA ? 1 : 0), 4, klatka);
  return komorkowa(o, beton, rozciagane(o, prety, strona), strona, klatka);
}

// --- Równowaga odkształceń ---

/** Krzywizny, wśród których szukamy największego momentu, 1/m. */
const KRZYWIZNY = Array.from({ length: 18 }, (_, i) => 0.004 * 100 ** (i / 17));

/** Największy moment przekroju płaskiego, kNm, z wykresami materiałów z rys. 3.1 i 3.3 i wydłużeniem od ciepła. */
export function momentZOdksztalceniami(o: PrzekrojWOgniu, prety: Prety, strona: Strona, klatka: number): number {
  const { model: { geometria: { h }, beton, stal }, pole: { z, y, T, szerokosci }, ustawienia: { kruszywo } } = o;
  const nz = z.length;
  const odSciskanej = (v: number) => (strona === 'dol' ? h - v : v);
  // Na komórkę: odległość od krawędzi ściskanej, największa siła, ε_c1, ε_cu1 i wydłużenie od ciepła.
  const komorki: number[] = [];
  for (let j = 0; j < y.length - 1; j++) {
    for (let i = 0; i < nz - 1; i++) {
      const w = szerokosci[j * (nz - 1) + i]!;
      if (w === 0) continue;
      const a = (klatka * y.length + j) * nz + i;
      const t = (T[a]! + T[a + 1]! + T[a + nz]! + T[a + nz + 1]!) / 4;
      const f = beton.fck * odczytaj(o.krzywaBetonu, t);
      if (f > 0) komorki.push(odSciskanej((y[j]! + y[j + 1]!) / 2), f * w * (y[j + 1]! - y[j]!), odczytaj(EPS_C1, t), odczytaj(EPS_CU1, t), wydluzenieBetonu(t, kruszywo));
    }
  }
  const k = Float64Array.from(komorki);
  const stalowe = prety.map((p) => {
    const t = o.pret(p).T[klatka]!;
    return { t: odSciskanej(p.y), As: p.As, eps: wydluzenieStali(t), sigma: prawoStali(stal, o.krzyweStali, t) };
  });

  let M = 0;
  /** Siła podłużna przy skróceniu krawędzi `e0` i krzywiźnie `kappa` (1/mm), rozciąganie dodatnie. Zapisuje też moment. */
  const sila = (e0: number, kappa: number): number => {
    let N = 0;
    M = 0;
    for (let i = 0; i < k.length; i += 5) {
      const skrocenie = e0 - kappa * k[i]! + k[i + 4]!;
      if (skrocenie <= 0) continue;
      const e1 = k[i + 2]!;
      const u = skrocenie / e1;
      const eu = k[i + 3]!;
      const F = k[i + 1]! * (u <= 1 ? (3 * u) / (2 + u * u * u) : skrocenie < eu ? (eu - skrocenie) / (eu - e1) : 0);
      N -= F;
      M -= F * k[i]!;
    }
    for (const p of stalowe) {
      const F = p.As * p.sigma(kappa * p.t - e0 - p.eps);
      N += F;
      M += F * p.t;
    }
    return N;
  };

  let najwiekszy = 0;
  for (const kappa of KRZYWIZNY) {
    // Im bardziej skrócona krawędź, tym mniej rozciągania, więc zero leży między skrajnymi stanami.
    let [a, b] = [-0.06, 0.12];
    let fa = sila(a, kappa / 1000);
    let fb = sila(b, kappa / 1000);
    if (fa < 0 || fb > 0) continue;
    let ostatnia = 0;
    for (let i = 0; i < 40 && b - a > 1e-7; i++) {
      const c = i < 3 || fa === fb ? (a + b) / 2 : (a * fb - b * fa) / (fb - fa);
      const f = sila(c, kappa / 1000);
      if (Math.abs(f) < 1) break;
      if (f > 0) {
        [a, fa] = [c, f];
        if (ostatnia === 1) fb /= 2;
        ostatnia = 1;
      } else {
        [b, fb] = [c, f];
        if (ostatnia === -1) fa /= 2;
        ostatnia = -1;
      }
    }
    najwiekszy = Math.max(najwiekszy, M / 1e6);
  }
  return najwiekszy;
}

/**
 * Od takiej wysokości strefy ściskanej (względem d) sprawdzamy odkształcenia. Przy mniejszej metoda komórkowa zawyża nośność
 * najwyżej o 4%, przy 0,45 już o ponad 20%.
 */
const MOCNO_ZBROJONY = 0.25;

/** Klatki, w których liczymy odkształcenia. Stosunek obu metod zmienia się powoli, więc pomiędzy wystarcza prosta. */
const WEZLY = [0, 6, 12, 18, 24, 36, 48];

const redukcje = new WeakMap<PoleTemperatury, Map<string, Tablica | null>>();

/** O ile zmniejszyć nośność z metody komórkowej w każdej klatce. null = przekrój nie jest mocno zbrojony. Zapamiętane razem z polem. */
export function redukcjaOdksztalcen(o: PrzekrojWOgniu, prety: Prety, strona: Strona): Tablica | null {
  const { model: { beton: { fck }, stal }, ustawienia: { kruszywo } } = o;
  let dlaPola = redukcje.get(o.pole);
  if (!dlaPola) redukcje.set(o.pole, (dlaPola = new Map()));
  const klucz = JSON.stringify([strona, fck, stal.fyk, stal.epsUk, odczytaj(o.krzyweStali.sy, 500), kruszywo, prety.map((p) => [p.y, p.z, p.As])]);
  const znana = dlaPola.get(klucz);
  if (znana !== undefined) return znana;

  const beton = betonWOgniu(o);
  const lista = rozciagane(o, prety, strona);
  const komorkowe = Array.from(o.pole.czasy, (_, klatka) => komorkowa(o, beton, lista, strona, klatka));
  let wynik: Tablica | null = null;
  if (komorkowe.some((n) => n.x > MOCNO_ZBROJONY * n.d)) {
    const wWezlach = WEZLY.map((k) => (komorkowe[k]!.MRd > 0 ? Math.min(1, momentZOdksztalceniami(o, prety, strona, k) / komorkowe[k]!.MRd) : 1));
    wynik = Float64Array.from(o.pole.czasy, (_, klatka) => {
      const i = Math.max(1, WEZLY.findIndex((k) => klatka <= k));
      const u = (klatka - WEZLY[i - 1]!) / (WEZLY[i]! - WEZLY[i - 1]!);
      return wWezlach[i - 1]! + u * (wWezlach[i]! - wWezlach[i - 1]!);
    });
  }
  // Przy przeciąganiu otuliny powstają setki wariantów, a wracamy tylko do ostatnich.
  if (dlaPola.size > 200) dlaPola.clear();
  dlaPola.set(klucz, wynik);
  return wynik;
}

// --- Ślad ---

const NAZWA: Record<Strona, string> = { dol: 'dolne', gora: 'górne' };

function zapiszSlad(
  o: PrzekrojWOgniu, lista: readonly PretRozciagany[], prety: Prety, strona: Strona, klatka: number, n: NosnoscZginaniaWOgniu, slad: Krok[],
): void {
  const { stal, beton: { fck } } = o.model;
  const minuta = o.pole.czasy[klatka]!;
  // Pręty symetryczne mają tę samą temperaturę, więc opisujemy je razem.
  const grupy = Map.groupBy(lista, (p) => `${p.pret.srednica}/${zKropka(p.F0, 3)}/${zKropka(o.pret(p.pret).T[klatka]!, 1)}`);
  const skladniki: string[] = [];
  for (const [i, grupa] of [...grupy.values()].entries()) {
    const { pret, reszta } = grupa[0]!;
    const T = o.pret(pret).T[klatka]!;
    const k = reszta[klatka]!;
    slad.push({
      symbol: `k_{s,${i + 1}}`, punkt: '4.2.4.3, tabl. 3.2a', jednostka: '', wynik: k,
      opis: `Pręty ${NAZWA[strona]}, ${grupa.length} fi ${pret.srednica}: po ${minuta} minutach mają ${pl(T)}°C i zostaje im ${pl(k * 100)}% wytrzymałości.`,
      wzor: String.raw`k_s(\theta)`, podstawienie: `k_s(${tex(T, 0)})`,
    });
    skladniki.push(String.raw`${grupa.length} \cdot ${tex(pret.As)} \cdot ${tex(k, 3)}`);
  }
  slad.push(
    {
      symbol: 'F_{s,fi}', punkt: '4.2.4.3', jednostka: 'kN', wynik: n.F,
      opis: 'Siła, którą gorące pręty jeszcze utrzymają. W pożarze współczynnik bezpieczeństwa stali wynosi 1, więc liczy się pełna f_yk.',
      wzor: String.raw`F_{s,fi} = \sum A_{s,i} \cdot k_s(\theta_i) \cdot f_{yk}`,
      podstawienie: String.raw`(${skladniki.join(' + ') || '0'}) \cdot ${tex(stal.fyk)} \cdot 10^{-3}`,
    },
    {
      symbol: 'x_{fi}', punkt: '4.2.4.2, tabl. 3.1', jednostka: 'mm', wynik: n.x,
      opis: 'Tyle betonu od krawędzi ściskanej równoważy pręty. Każda komórka liczy się tyle, ile zostało z jej wytrzymałości.',
      wzor: String.raw`\sum_{x_{fi}} k_c(\theta) \cdot f_{ck} \cdot \Delta A = F_{s,fi}`,
      podstawienie: String.raw`f_{ck} = ${tex(fck)}`,
    },
    {
      symbol: 'z_{fi}', punkt: '6.1', jednostka: 'mm', wynik: n.z,
      opis: 'Ramię sił: odległość środka prętów od środka ściskanego betonu.',
      wzor: String.raw`z_{fi} = d_{fi} - a_{c,fi}`, podstawienie: `${tex(n.d)} - ${tex(n.d - n.z)}`,
    },
  );
  if (n.redukcja < 1) {
    slad.push({
      symbol: String.raw`\rho_{\varepsilon}`, punkt: '4.2.4.3, rys. 3.1 i 3.3', jednostka: '', wynik: n.redukcja,
      opis: 'Belka jest mocno zbrojona, więc beton miażdży się, zanim pręty w pełni popłyną. O tyle zmniejsza to nośność.',
      wzor: String.raw`\rho_{\varepsilon} = \frac{M(\varepsilon)}{F_{s,fi} \cdot z_{fi}}`,
      podstawienie: String.raw`\frac{${tex(n.MRd)}}{${tex(n.MRd / n.redukcja)}}`,
    });
  }
  const zBetonu = n.MRd / n.redukcja < (n.F * n.z) / 1e3 - 1e-6;
  slad.push({
    symbol: 'M_{Rd,fi}', punkt: '6.1, 4.2.4', jednostka: 'kNm', wynik: n.MRd,
    opis: zBetonu ? 'Nośność na zginanie w pożarze. Decyduje beton: nie zrównoważy całej siły w prętach.' : `Nośność na zginanie po ${minuta} minutach pożaru.`,
    wzor: String.raw`M_{Rd,fi} = ${n.redukcja < 1 ? String.raw`\rho_{\varepsilon} \cdot ` : ''}F_{s,fi} \cdot z_{fi}`,
    podstawienie: String.raw`${n.redukcja < 1 ? String.raw`${tex(n.redukcja, 3)} \cdot ` : ''}${tex(zBetonu ? (n.MRd / n.redukcja / n.z) * 1e3 : n.F)} \cdot ${tex(n.z)} \cdot 10^{-3}`,
  });
  const kontrola = nosnoscIzotermy(o, prety, strona, klatka);
  slad.push({
    symbol: 'M_{Rd,fi,500}', punkt: 'załącznik B.1', jednostka: 'kNm', wynik: kontrola.MRd,
    opis: `Kontrola prostszą metodą izotermy 500°C: gorętszy beton odpada, chłodniejszy ma pełną wytrzymałość. Do wyniku jej nie bierzemy.`,
    wzor: String.raw`M_{Rd,fi,500} = F_{s,fi} \cdot z_{500}`, podstawienie: String.raw`${tex(kontrola.F)} \cdot ${tex(kontrola.z)} \cdot 10^{-3}`,
  });
}

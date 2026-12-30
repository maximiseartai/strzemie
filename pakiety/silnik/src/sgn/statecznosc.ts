/**
 * Stateczność boczna, 5.9. Wąska i wysoka belka bez stropu przechyla się na bok, zanim wyczerpie się przekrój. Gdy norma nie pozwala
 * tego pominąć (5.40a), liczymy moment krytyczny i drugi rząd: belka od początku lekko wygięta w bok skręca się pod obciążeniem,
 * a wtedy pionowy moment zgina ją także w bok.
 *
 * Wzór na moment krytyczny i C1, C2 dotyczą podpór widełkowych i obciążenia równomiernego. Podano je z pamięci i sprawdzono na belce
 * z podręcznika Petersena (odchyłka do 6%, bo pomijamy skręcanie skrępowane, które belce tylko pomaga). N, mm, MPa.
 */
import type { Model } from '../model.ts';
import type { Krok } from '../wyniki.ts';
import { tex } from './wspolne.ts';

const [C1, C2] = [1.12, 0.45];
/** Wygięcie boczne przyjmowane przed obciążeniem, część długości belki, 5.9(2). */
const WYGIECIE_WSTEPNE = 1 / 300;
/** Ile sztywności skrętnej zostaje po zarysowaniu od zginania. Badania dźwigarów, research/11, p. 3.2. */
const PO_ZARYSOWANIU = 1 / 3;
/** Współczynnik modułu betonu do drugiego rzędu, 5.8.6(3) (5.20). */
const GAMMA_CE = 1.2;

export interface SztywnoscBoczna {
  /** Na zginanie w bok, Nmm². */
  EIz: number;
  /** Na skręcanie, Nmm². */
  GIt: number;
}

/** @param x wysokość strefy ściskanej, mm: tylko ona opiera się wyginaniu w bok  @param strona strona rozciągana */
export function sztywnoscBoczna({ geometria: g, beton: { Ecm } }: Model, x: number, strona: 'dol' | 'gora'): SztywnoscBoczna {
  const E = Ecm / GAMMA_CE;
  const [od, dokad] = strona === 'dol' ? [g.h - x, g.h] : [0, x];
  // Szerokość zmienia się w pasie liniowo, więc jej sześcian całkujemy dokładnie wzorem Simpsona dla wielomianu trzeciego stopnia.
  const Iz = g.pasy.reduce((s, { y0, y1, b0, b1 }) => {
    const [a, b] = [Math.max(y0, od), Math.min(y1, dokad)];
    if (b <= a) return s;
    const w = (y: number) => (b0 + ((b1 - b0) * (y - y0)) / (y1 - y0)) ** 3 / 12;
    return s + ((b - a) / 6) * (w(a) + 4 * w((a + b) / 2) + w(b));
  }, 0);
  const J = g.rury(0).at(-1)!.rury.reduce((s, r) => s + r.J, 0);
  return { EIz: E * Iz, GIt: (E / 2.4) * J * PO_ZARYSOWANIU };
}

/** Moment, przy którym belka traci stateczność, Nmm. @param zg wysokość obciążenia nad środkiem ścinania, mm */
export function momentKrytyczny({ EIz, GIt }: SztywnoscBoczna, L: number, zg: number): number {
  const zeta = ((C2 * zg * Math.PI) / L) * Math.sqrt(EIz / GIt);
  return ((C1 * Math.PI) / L) * Math.sqrt(EIz * GIt) * (Math.sqrt(1 + zeta * zeta) - zeta);
}

export interface DrugiRzad {
  Mcr: number;
  /** Ile razy drugi rząd powiększa skręcenie. Nieskończoność = belka straciła stateczność. */
  wzmocnienie: number;
  /** Obrót przekroju w środku, rad. */
  obrot: number;
  /** Moment skręcający przy podporze i moment w bok w środku, Nmm. */
  T: number;
  Mbok: number;
}

/**
 * Belka wygięta w bok o e0 w kształcie sinusa. Obciążenie wisi obok podpór, więc ją skręca, a obrócony przekrój zgina się też w bok.
 * @param M największy moment, Nmm  @param L odległość stężeń przeciwskrętnych, mm  @param belka cała długość belki, mm
 */
export function drugiRzadBoczny(s: SztywnoscBoczna, M: number, L: number, belka: number, zg: number): DrugiRzad {
  const Mcr = momentKrytyczny(s, L, zg);
  const e0 = belka * WYGIECIE_WSTEPNE;
  const wzmocnienie = M < Mcr ? 1 / (1 - (M / Mcr) ** 2) : Infinity;
  // Obciążenie równomierne o tym samym momencie: q = 8M/L².
  const q = (8 * M) / (L * L);
  const obrot = (wzmocnienie * q * e0 * L * L) / (Math.PI ** 2 * s.GIt);
  return { Mcr, wzmocnienie, obrot, T: (wzmocnienie * q * e0 * L) / Math.PI, Mbok: M * obrot };
}

export function opiszDrugiRzad(s: SztywnoscBoczna, r: DrugiRzad, M: number, L: number, belka: number, zg: number, slad: Krok[]): void {
  slad.push({
    symbol: 'EI_z', punkt: '5.8.6(3) (5.20)', jednostka: 'MNm²', wynik: s.EIz / 1e12,
    opis: 'Sztywność na wyginanie w bok. Liczy się tylko strefa ściskana, bo reszta przekroju jest popękana.',
    wzor: String.raw`EI_z = \frac{E_{cm}}{1{,}2} \cdot \int_x \frac{b^3}{12}\,dy`, podstawienie: tex(s.EIz / 1e12, 3),
  }, {
    symbol: 'GI_t', punkt: 'przyjęcie własne', jednostka: 'MNm²', wynik: s.GIt / 1e12,
    opis: 'Sztywność na skręcanie po zarysowaniu. Bierzemy jedną trzecią tego, co ma belka bez rys, jak w badaniach dźwigarów.',
    wzor: String.raw`GI_t = \frac{1}{3} \cdot \frac{E_{cm}}{1{,}2 \cdot 2{,}4} \cdot J`, podstawienie: tex(s.GIt / 1e12, 3),
  }, {
    symbol: 'M_{cr}', punkt: '5.9(1), 5.9(4)', jednostka: 'kNm', wynik: r.Mcr / 1e6,
    opis: `Moment krytyczny, przy którym idealnie prosta belka nagle przechyla się na bok. Obciążenie działa ${zg >= 0 ? 'nad' : 'pod'} środkiem ścinania, co ${zg >= 0 ? 'jej szkodzi' : 'ją prostuje'}.`,
    wzor: String.raw`M_{cr} = 1{,}12 \cdot \frac{\pi}{L} \cdot \sqrt{EI_z \cdot GI_t} \cdot (\sqrt{1 + \zeta^2} - \zeta),\quad \zeta = 0{,}45 \cdot z_g \cdot \frac{\pi}{L} \cdot \sqrt{\frac{EI_z}{GI_t}}`,
    podstawienie: String.raw`L = ${tex(L / 1000, 2)}\ m,\ z_g = ${tex(zg)}\ mm`,
  });
  if (!Number.isFinite(r.wzmocnienie)) return;
  slad.push({
    symbol: String.raw`\theta`, punkt: '5.9(2)', jednostka: 'mrad', wynik: r.obrot * 1e3,
    opis: `Obrót przekroju w środku. Belka jest od początku wygięta w bok o 1/300 długości, a drugi rząd powiększa skręcenie ${tex(r.wzmocnienie, 2).replace('{,}', ',')} raza.`,
    wzor: String.raw`\theta = \frac{1}{1 - (M_{Ed}/M_{cr})^2} \cdot \frac{8 \cdot M_{Ed} \cdot e_0}{\pi^2 \cdot GI_t}`,
    podstawienie: String.raw`${tex(r.wzmocnienie, 3)} \cdot \frac{8 \cdot ${tex(M / 1e6, 2)} \cdot ${tex(belka * WYGIECIE_WSTEPNE)}}{\pi^2 \cdot ${tex(s.GIt / 1e12, 3)}} \cdot 10^{-3}`,
  }, {
    symbol: 'M_{z,II}', punkt: '5.9(1)', jednostka: 'kNm', wynik: r.Mbok / 1e6,
    opis: 'Moment w bok, który pojawia się, gdy obrócony przekrój dźwiga pionowe obciążenie.',
    wzor: String.raw`M_{z,II} = M_{Ed} \cdot \theta`, podstawienie: String.raw`${tex(M / 1e6, 2)} \cdot ${tex(r.obrot, 5)}`,
  }, {
    symbol: 'T_{Ed}', punkt: '5.9(4)', jednostka: 'kNm', wynik: r.T / 1e6,
    opis: 'Moment skręcający przy podporze. Podpora musi go przejąć, więc koniec belki nie może się obracać.',
    wzor: String.raw`T_{Ed} = \frac{1}{1 - (M_{Ed}/M_{cr})^2} \cdot \frac{8 \cdot M_{Ed} \cdot e_0}{\pi \cdot L}`,
    podstawienie: String.raw`${tex(r.wzmocnienie, 3)} \cdot \frac{8 \cdot ${tex(M / 1e6, 2)} \cdot ${tex(belka * WYGIECIE_WSTEPNE)}}{\pi \cdot ${tex(L)}}`,
  });
}


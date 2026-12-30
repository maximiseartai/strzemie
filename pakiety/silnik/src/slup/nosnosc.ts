/**
 * Nośność słupa na siłę podłużną i momenty: cała krzywa M-N z punktami, o które pyta się na zajęciach, i nośność przy danej sile, 6.1.
 * Na zewnątrz ściskanie jest dodatnie, kN i kNm.
 */
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { graniceOsiowe, opiszStanGraniczny, stanGraniczny, stanWKierunku, type MaterialyGraniczne, type OpisStanuGranicznego, type PunktGraniczny } from '../przekroj/ukosnie.ts';
import { tex } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import type { GeometriaSlupa } from './przekroj.ts';

export interface PunktMN {
  N: number;
  M: number;
}

export const PUNKTY_KRZYWEJ = {
  sciskanie: { nazwa: 'Samo ściskanie', opis: 'Cały beton skraca się o 2‰ i ma pełną wytrzymałość. Większej siły słup nie przeniesie.' },
  pretyBezSily: { nazwa: 'Pręty po drugiej stronie bez siły', opis: 'Oś obojętna przechodzi przez skrajne pręty. Powyżej tego punktu wszystkie pręty są ściskane.' },
  zrownowazone: { nazwa: 'Zniszczenie zrównoważone', opis: 'Beton pęka dokładnie wtedy, gdy rozciągane pręty zaczynają płynąć. Tutaj moment jest prawie największy.' },
  zginanie: { nazwa: 'Samo zginanie', opis: 'Bez siły podłużnej słup pracuje jak belka.' },
  rozciaganie: { nazwa: 'Samo rozciąganie', opis: 'Beton jest popękany, całą siłę niosą pręty.' },
} as const;
export type IdPunktuMN = keyof typeof PUNKTY_KRZYWEJ;

export interface CharakterystycznyMN extends PunktMN {
  id: IdPunktuMN;
  /** Którą stronę rozciąga moment. Na końcach krzywej obie. */
  strona: 1 | -1 | 0;
  /** Wysokość strefy ściskanej, mm. Nieskończona przy samym ściskaniu, zero przy samym rozciąganiu. */
  x: number;
  /** Odkształcenie najbardziej rozciąganego pręta, ‰, ujemne = ściskany. */
  epsStali: number;
}

export interface KrzywaMN {
  kierunek: Plaszczyzna;
  /** Zamknięta: od samego rozciągania przez momenty dodatnie do samego ściskania i z powrotem przez ujemne. */
  punkty: PunktMN[];
  charakterystyczne: CharakterystycznyMN[];
}

const KAT: Record<Plaszczyzna, readonly [dodatni: number, ujemny: number]> = { pion: [0, Math.PI], bok: [Math.PI / 2, -Math.PI / 2] };
/** Tak gęsto liczymy krzywą: najpierw położenia osi obojętnej w przekroju, potem poza nim. */
const W_PRZEKROJU = 28;
const POZA = 10;

/** Moment w wybranym kierunku ze stanu przekroju, Nmm. */
const wKierunku = (kierunek: Plaszczyzna, q: { M: number; Mbok: number }): number => (kierunek === 'pion' ? q.M : q.Mbok);

export function krzywaMN(g: GeometriaSlupa, m: MaterialyGraniczne, kierunek: Plaszczyzna): KrzywaMN {
  const p = g.ukosny;
  const kN = (q: { N: number; M: number; Mbok: number }): PunktMN => ({ N: -q.N / 1e3 + 0, M: wKierunku(kierunek, q) / 1e6 });
  // Różne pręty na bokach skręcają oś obojętną, więc wtedy każdy punkt krzywej szuka osi, przy której nie ma momentu w poprzek.
  const prosta = kierunek === 'pion' ? g.symetria.bok : g.symetria.pion;
  const charakterystyczne: CharakterystycznyMN[] = [];
  const galaz = (znak: 1 | -1): PunktMN[] => {
    const kat = KAT[kierunek][znak === 1 ? 0 : 1];
    /** null = przy tej sile nie da się już zginać tylko w tym kierunku. */
    const stan = (t: number): PunktGraniczny | null => {
      const s = stanGraniczny(p, m, kat, t);
      return prosta ? s : stanWKierunku(p, m, { N: s.N, M: kierunek === 'pion' ? znak : 0, Mbok: kierunek === 'bok' ? znak : 0 });
    };
    const { d1, x } = opiszStanGraniczny(p, m, stanGraniczny(p, m, kat, 0.5));
    const wymiar = 2 * x;
    const zrownowazone = (d1 / wymiar) * (m.epsCu2 / (m.epsCu2 + m.fyd / m.Es));
    const dodaj = (id: IdPunktuMN, s: PunktGraniczny | null) => {
      if (!s) return;
      const { x, epsStali } = opiszStanGraniczny(p, m, s);
      charakterystyczne.push({ id, strona: znak, ...kN(s), x, epsStali: epsStali * 1e3 });
    };
    dodaj('pretyBezSily', stan(d1 / wymiar));
    dodaj('zrownowazone', stan(zrownowazone));
    const zginanie = stanWKierunku(p, m, { N: 0, M: kierunek === 'pion' ? znak : 0, Mbok: kierunek === 'bok' ? znak : 0 });
    dodaj('zginanie', zginanie);
    const t = [
      // Przy małej strefie ściskanej siła zmienia się najszybciej, więc tam jest gęściej.
      ...Array.from({ length: W_PRZEKROJU }, (_, i) => ((i + 1) / W_PRZEKROJU) ** 1.6), ...Array.from({ length: POZA - 1 }, (_, i) => 1 + (i + 1) / POZA),
      zrownowazone, d1 / wymiar, ...(zginanie ? [zginanie.t] : []),
    ].sort((a, b) => a - b);
    return t.flatMap((v) => { const s = stan(v); return s ? [kN(s)] : []; });
  };
  const [dodatnia, ujemna] = [galaz(1), galaz(-1)];
  const { rozciaganie, sciskanie } = graniceOsiowe(p, m);
  // Gdy koniec krzywej ma moment w poprzek, zginanie w jednym kierunku kończy się tam, gdzie sama siła.
  const [dol, gora] = prosta ? [kN(rozciaganie), kN(sciskanie)] : [{ N: -najwiekszaSila(g, m, 'rozciaganie'), M: 0 }, { N: najwiekszaSila(g, m), M: 0 }];
  charakterystyczne.push({ id: 'rozciaganie', strona: 0, ...dol, x: 0, epsStali: Infinity }, { id: 'sciskanie', strona: 0, ...gora, x: Infinity, epsStali: -m.epsC2 * 1e3 });
  return { kierunek, punkty: [dol, ...dodatnia, gora, ...ujemna.reverse()], charakterystyczne };
}

/** Moment, który przekrój przenosi przy danej sile, w kierunku momentu działającego. */
export interface NosnoscPrzySile {
  /** kNm, wypadkowy. Zero, gdy sama siła jest za duża. */
  MRd: number;
  stan: PunktGraniczny | null;
  opis: OpisStanuGranicznego | null;
}

/** @param N ściskanie dodatnie, kN, @param M i @param Mbok kierunek momentu, wielkość nie ma znaczenia */
export function nosnoscPrzySile(g: GeometriaSlupa, m: MaterialyGraniczne, N: number, M: number, Mbok: number): NosnoscPrzySile {
  const stan = stanWKierunku(g.ukosny, m, { N: -N * 1e3, M, Mbok });
  if (!stan) return { MRd: 0, stan: null, opis: null };
  return { MRd: Math.hypot(stan.M, stan.Mbok) / 1e6, stan, opis: opiszStanGraniczny(g.ukosny, m, stan) };
}

/**
 * Największa siła w środku przekroju, kN, bez znaku. Przy takich samych prętach po obu stronach to koniec krzywej. Przy różnych koniec krzywej
 * ma swój moment, a sama siła wychodzi z niej wcześniej: wtedy, gdy przekrój przestaje przenosić choćby mały moment w przeciwną stronę.
 */
export function najwiekszaSila(g: GeometriaSlupa, m: MaterialyGraniczne, rodzaj: 'sciskanie' | 'rozciaganie' = 'sciskanie'): number {
  const { N, M, Mbok } = graniceOsiowe(g.ukosny, m)[rodzaj];
  if (g.symetria.pion && g.symetria.bok) return Math.abs(N) / 1e3;
  let [a, b] = [0, 1];
  while (b - a > 1e-7) {
    const s = (a + b) / 2;
    if (stanWKierunku(g.ukosny, m, { N: s * N, M: -M, Mbok: -Mbok })) a = s;
    else b = s;
  }
  return (a * Math.abs(N)) / 1e3;
}

/** Kroki od siły do momentu, tak jak robi się to na kartce: oś obojętna, odkształcenia, siły, ramię. @param N kN */
export function opiszNosnosc(g: GeometriaSlupa, m: MaterialyGraniczne, kierunek: Plaszczyzna, N: number, { MRd, stan, opis }: NosnoscPrzySile, slad: Krok[]): void {
  const os = kierunek === 'pion' ? 'y' : 'z';
  if (!stan || !opis) {
    slad.push({
      symbol: 'N_{Rd}', nazwa: 'Największa siła', punkt: '6.1(5)', jednostka: 'kN', wynik: najwiekszaSila(g, m),
      opis: 'Tyle przenosi cały przekrój ściskany równomiernie o 2‰. Siła w słupie jest większa, więc na moment nie zostaje nic. Stal ma przy tym skróceniu najwyżej 400 MPa.',
      wzor: String.raw`N_{Rd} = f_{cd} \cdot (A_c - A_s) + \sigma_s(\varepsilon_{c2}) \cdot A_s`,
      podstawienie: String.raw`${tex(m.fcd, 2)} \cdot (${tex(g.A, 0)} - ${tex(g.As, 0)}) + ${tex(Math.min(m.Es * m.epsC2, m.fyd))} \cdot ${tex(g.As, 0)}`,
    });
    return;
  }
  const { x, d1, epsStali, Fs, Fc, z, sciskanie } = opis;
  /** Jak daleko od środka, po stronie ściskanej, działa wypadkowa ściskania, m. */
  const ec = (kierunek === 'pion' ? sciskanie.y * Math.sign(stan.M) : -sciskanie.z * Math.sign(stan.Mbok)) / 1e3;
  const wymiar = kierunek === 'pion' ? g.h : g.b;
  if (Number.isFinite(x) && x <= wymiar) {
    slad.push({
      symbol: 'x', nazwa: 'Strefa ściskana', punkt: '6.1(2)', jednostka: 'mm', wynik: x,
      opis: 'Program przesuwa oś obojętną tak długo, aż siły w betonie i w prętach dadzą razem siłę w słupie.',
      wzor: String.raw`\sum F(x) = N_{Ed}`, podstawienie: String.raw`F_c - F_s = ${tex(Fc / 1e3)} - ${tex(Fs / 1e3)} = ${tex(N)}\ \text{kN}`,
    });
  }
  slad.push({
    symbol: String.raw`\varepsilon_{s1}`, nazwa: 'Odkształcenie skrajnych prętów', punkt: '6.1(3), rys. 6.1', jednostka: '‰', wynik: epsStali * 1e3,
    opis: epsStali > m.fyd / m.Es ? 'Pręty płyną, zanim beton się skruszy. Zniszczenie widać wcześniej.'
      : epsStali > 0 ? 'Pręty są rozciągane, ale jeszcze nie płyną. Pierwszy skruszy się beton.' : 'Pręty po drugiej stronie też są ściskane.',
    ...(Number.isFinite(x) && x <= wymiar
      ? { wzor: String.raw`\varepsilon_{s1} = \varepsilon_{cu2} \cdot \frac{d - x}{x}`, podstawienie: String.raw`${tex(m.epsCu2 * 1e3)} \cdot \frac{${tex(d1)} - ${tex(x)}}{${tex(x)}}` }
      : { wzor: String.raw`\varepsilon_{c2} \text{ w odległości } (1 - \varepsilon_{c2}/\varepsilon_{cu2}) \cdot h`, podstawienie: String.raw`\varepsilon_{c2} = ${tex(m.epsC2 * 1e3)}` }),
  }, {
    symbol: `M_{Rd,${os}}`, nazwa: 'Nośność na zginanie przy tej sile', punkt: '6.1', jednostka: 'kNm', wynik: MRd,
    ...(Fs > 0 ? {
      opis: 'Moment wszystkich sił względem środka przekroju: siła w rozciąganych prętach na ramieniu do ściskania i siła podłużna na jego mimośrodzie.',
      wzor: String.raw`M_{Rd} = F_s \cdot z + N_{Ed} \cdot e_c`,
      podstawienie: String.raw`${tex(Fs / 1e3)} \cdot ${tex(z / 1e3, 3)} + ${tex(N)} \cdot ${tex(ec, 4)}`,
    } : {
      opis: 'Cały przekrój jest ściskany, a moment bierze się z tego, że wypadkowa ściskania leży obok środka.',
      wzor: String.raw`M_{Rd} = F_c \cdot e_c`, podstawienie: String.raw`${tex(Fc / 1e3)} \cdot ${tex(ec, 4)}`,
    }),
  });
}

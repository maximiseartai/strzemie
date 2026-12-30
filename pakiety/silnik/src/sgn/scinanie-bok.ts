/**
 * Ścinanie w bok i ścinanie w dwóch kierunkach naraz. Norma nie podaje na to reguły dla belek, więc:
 * - w samym kierunku bocznym obowiązują zwykłe wzory z 6.2, tylko obrócone o 90°,
 * - strzemiona i krzyżulce sprawdza reguła P. Marka z rozprawy „Zweiachsig durch Biegung und Querkräfte beanspruchte Stahlbetonträger”,
 *   wzory (3.32) i (3.33): ukośna siła skupia się w narożu, więc jedno ramię strzemienia niesie więcej niż połowę,
 * - beton bez strzemion sprawdza elipsa.
 * Za przekątną przekroju reguła Marka skacze. Tu mnożnik zostaje stały, więc obie strony schodzą się bez skoku. To przyjęcie własne
 * sprawdzone na pięciu belkach z badań, research/17, p. 4.3.
 */
import type { Model, Sekcja } from '../model.ts';
import { poleKola } from '../przekroj/prety.ts';
import type { Krok } from '../wyniki.ts';
import { alfaCw, nosnoscBezStrzemion, type ZakresSily } from './scinanie.ts';
import { fcd, fywd, ni, tex } from './wspolne.ts';

/** Strona rozciągana przy zginaniu w bok: `przod` jest bliżej patrzącego. */
export type StronaBoczna = 'przod' | 'tyl';

export interface PasBoczny {
  /** Wysokość betonu, który przenosi siłę boczną: cały środnik, a w skrzynce obie płyty o grubości cieńszej z nich, mm. */
  b: number;
  /** Od krawędzi ściskanej do środka prętów po stronie rozciąganej, mm. 0 = nie ma ich tam. */
  d: number;
  /** Pole tych prętów, mm². */
  As: number;
  /** Ich numery w sekcji. */
  prety: number[];
  /** Poziome ramiona strzemion na milimetr belki, mm²/mm. */
  AswNaS: number;
}

/** W przekroju z półkami pracuje tylko środnik, bo badań ścinania ukośnego takich belek nie ma. */
export function pasBoczny({ geometria: g, projekt: { zbrojenie: { polki } } }: Model, { prety, strzemiona: s }: Sekcja, strona: StronaBoczna): PasBoczny {
  const znak = strona === 'przod' ? 1 : -1;
  const polowa = g.otwor ? (g.srodniki.at(-1)!.z + g.srodniki.at(-1)!.b / 2) : Math.min(g.srodniki[0]!.bDol, g.srodniki[0]!.bGora) / 2;
  const wPasie = prety.flatMap((p, i) => (p.z * znak > 1e-6 && p.z * znak <= polowa + 1e-6 ? [i] : []));
  const As = wPasie.reduce((suma, i) => suma + prety[i]!.As, 0);
  const wPlycie = polki ? ((polki.zamkniete ? 2 : 1) * poleKola(polki.srednica)) / polki.rozstaw : s ? s.Asw1 / s.rozstaw : 0;
  return {
    b: g.otwor ? 2 * Math.min(...g.polki.map((p) => p.grubosc)) : g.h,
    d: As > 0 ? polowa + wPasie.reduce((suma, i) => suma + prety[i]!.As * prety[i]!.z * znak, 0) / As : 0,
    As, prety: wPasie,
    // Zamknięte strzemię ma jedno ramię na dole i jedno na górze, bez względu na liczbę ramion pionowych.
    AswNaS: g.otwor ? 2 * wPlycie : s ? (2 * poleKola(s.srednica)) / s.rozstaw : 0,
  };
}

export interface NosnoscBoczna {
  d: number;
  z: number;
  /** kN. */
  VRdc: number;
  VRds: number;
  VRdmax: number;
}

/** @param Asl pręty rozciągane zakotwione poza przekrojem, mm² */
export function nosnoscWBok(
  model: Model, sekcja: Sekcja, { b, d, AswNaS }: PasBoczny, { Asl, cotTheta, N, z }: { Asl: number; cotTheta: number; N?: ZakresSily; z?: number }, slad?: Krok[],
): NosnoscBoczna {
  if (d === 0) return { d, z: 0, VRdc: 0, VRds: 0, VRdmax: 0 };
  const wlasny: Krok[] = [];
  const VRdc = nosnoscBezStrzemion(model, { b, d, Asl, ...(N && { N }) }, slad && wlasny);
  const nuFcd = ni(model) * fcd(model) * alfaCw(model, N);
  if (slad) {
    const [k] = wlasny.slice(-1);
    slad.push({ ...k!, symbol: 'V_{Rd,c,y}', opis: `To samo dla siły bocznej: beton bez strzemion przy wysokości użytecznej ${tex(d).replace('{,}', ',')} mm liczonej w poprzek belki.` });
  }
  if (!sekcja.strzemiona) return { d, z: 0.9 * d, VRdc, VRds: 0, VRdmax: (0.5 * b * d * nuFcd) / 1e3 };
  const ramie = z ?? 0.9 * d;
  const VRds = (AswNaS * ramie * fywd(model) * cotTheta) / 1e3;
  const VRdmax = (b * ramie * nuFcd) / (cotTheta + 1 / cotTheta) / 1e3;
  slad?.push({
    symbol: 'V_{Rd,s,y}', punkt: '6.2.3(3) (6.8)', jednostka: 'kN', wynik: VRds,
    opis: 'Siła boczna, którą przeniosą poziome ramiona strzemion, dolne i górne.',
    wzor: String.raw`V_{Rd,s,y} = \frac{A_{sw,poz}}{s} \cdot z_y \cdot f_{ywd} \cdot \cot\theta`,
    podstawienie: String.raw`${tex(AswNaS, 4)} \cdot ${tex(ramie)} \cdot ${tex(fywd(model))} \cdot ${tex(cotTheta, 3)} \cdot 10^{-3}`,
  }, {
    symbol: 'V_{Rd,max,y}', punkt: '6.2.3(3) (6.9)', jednostka: 'kN', wynik: VRdmax,
    opis: 'Siła boczna, przy której miażdżą się ukośne krzyżulce betonowe.',
    wzor: String.raw`V_{Rd,max,y} = \frac{h \cdot z_y \cdot \nu \cdot f_{cd}}{\cot\theta + \tan\theta}`,
    podstawienie: String.raw`\frac{${tex(b)} \cdot ${tex(ramie)} \cdot ${tex(nuFcd, 3)}}{${tex(cotTheta, 3)} + \frac{1}{${tex(cotTheta, 3)}}} \cdot 10^{-3}`,
  });
  return { d, z: ramie, VRdc, VRds, VRdmax };
}

/** Jak ukośna siła rozkłada się na ramiona strzemienia i krzyżulce. */
export interface RegulaNaroza {
  /** Położenie siły między kierunkiem głównym (0) a przekątną przekroju (1). */
  r: number;
  glowny: 'pion' | 'bok';
  /** Siły zastępcze w ramionach pionowych i poziomych, kN. Porównuje się je z nośnością w jednym kierunku. */
  pion: number;
  bok: number;
  /** Tyle razy bardziej ukośna siła ściska krzyżulce. */
  krzyzulce: number;
}

/** Za przekątną składowa mniejsza działa z tym mnożnikiem, czyli tak, jak wychodzi z reguły dokładnie na przekątnej. */
const ZA_PRZEKATNA = 2;
/** Przyrost ściskania krzyżulców na przekątnej, (3.33) przy szerokości współpracującej 0,6·b. */
const KRZYZULCE_NA_PRZEKATNEJ = 1 / 0.6 - 1;

/** @param Vpion i `Vbok` nieujemne, kN  @param b szerokość i `h` wysokość środnika, mm */
export function regulaNaroza(Vpion: number, Vbok: number, b: number, h: number): RegulaNaroza {
  const V = Math.hypot(Vpion, Vbok);
  // Porównanie V_bok/V_pion z b/h: przekątna dzieli kierunki na bliższe pionu i bliższe poziomu.
  const pionowa = Vbok * h <= Vpion * b;
  const r = V === 0 ? 0 : pionowa ? (Vbok * h) / (Vpion * b) : (Vpion * b) / (Vbok * h);
  const proporcja = pionowa ? b / h : h / b;
  const glowna = (1 + (2 / Math.sqrt(proporcja ** 2 + 1) - 1) * Math.sqrt(r)) * V;
  return {
    r, glowny: pionowa ? 'pion' : 'bok',
    pion: pionowa ? glowna : ZA_PRZEKATNA * Vpion,
    bok: pionowa ? ZA_PRZEKATNA * Vbok : glowna,
    krzyzulce: 1 + KRZYZULCE_NA_PRZEKATNEJ * Math.sqrt(r),
  };
}

/** Nośność krzyżulców przy sile ukośnej: od kierunku głównego liniowo do mniejszej z obu na przekątnej. Przejście jest przyjęciem własnym. */
export const krzyzulceUkosnie = ({ r, glowny }: RegulaNaroza, pion: number, bok: number): number =>
  (1 - r) * (glowny === 'pion' ? pion : bok) + r * Math.min(pion, bok);

/** Kroki, które tłumaczą, skąd bierze się siła w ramionach. */
export function opiszRegule(q: RegulaNaroza, Vpion: number, Vbok: number, b: number, h: number, slad: Krok[]): void {
  const pionowa = q.glowny === 'pion';
  const proporcja = pionowa ? b / h : h / b;
  const znaki = pionowa ? ['b', 'h', 'z', 'y'] : ['h', 'b', 'y', 'z'];
  const glowna = pionowa ? q.pion : q.bok;
  slad.push({
    symbol: 'r', punkt: 'P. Mark (3.31)', jednostka: '', wynik: q.r,
    opis: 'Położenie siły między kierunkiem ściany a przekątną przekroju: 0 = wzdłuż ściany, 1 = po przekątnej.',
    wzor: String.raw`r = \frac{V_{${znaki[3]}}}{V_{${znaki[2]}}} \cdot \frac{${znaki[1]}}{${znaki[0]}}`,
    podstawienie: String.raw`\frac{${tex(pionowa ? Vbok : Vpion, 2)}}{${tex(pionowa ? Vpion : Vbok, 2)}} \cdot \frac{${tex(pionowa ? h : b)}}{${tex(pionowa ? b : h)}}`,
  }, {
    symbol: String.raw`V_{${znaki[2]},zast}`, punkt: 'P. Mark (3.32)', jednostka: 'kN', wynik: glowna,
    opis: `Siła, na którą trzeba sprawdzić ${pionowa ? 'pionowe' : 'poziome'} ramiona strzemion. Ukośna siła zbiera się w narożu, więc jedno ramię pracuje bardziej niż drugie. Norma tego nie opisuje.`,
    wzor: String.raw`V_{${znaki[2]},zast} = (1 + (\frac{2}{\sqrt{(${znaki[0]}/${znaki[1]})^2 + 1}} - 1) \cdot \sqrt{r}) \cdot \sqrt{V_z^2 + V_y^2}`,
    podstawienie: String.raw`(1 + (\frac{2}{\sqrt{${tex(proporcja, 3)}^2 + 1}} - 1) \cdot \sqrt{${tex(q.r, 4)}}) \cdot ${tex(Math.hypot(Vpion, Vbok), 2)}`,
  }, {
    symbol: String.raw`V_{${znaki[3]},zast}`, punkt: 'przyjęcie własne', jednostka: 'kN', wynik: pionowa ? q.bok : q.pion,
    opis: `Siła dla ${pionowa ? 'poziomych' : 'pionowych'} ramion. Mnożnik 2 to wartość z tej samej reguły dla siły po przekątnej.`,
    wzor: String.raw`V_{${znaki[3]},zast} = 2 \cdot V_{${znaki[3]}}`, podstawienie: String.raw`2 \cdot ${tex(pionowa ? Vbok : Vpion, 2)}`,
  });
}

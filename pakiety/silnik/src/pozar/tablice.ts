/**
 * Metoda tabelaryczna, PN-EN 1992-1-2, 5.6: belka ma klasę R, gdy jest dość szeroka, a osie prętów leżą dość głęboko.
 * To droga równoprawna z obliczeniem, 4.1(1), i ma osobny wynik. Gdy tablica jest spełniona, norma nie wymaga sprawdzania
 * ścinania, skręcania, zakotwienia ani odpryskiwania, 5.1(3) i (4).
 */
import type { Krok } from '../wyniki.ts';
import { pl, tex, wGore } from '../sgn/wspolne.ts';
import { temperaturaKrytyczna } from './materialy.ts';

export const KLASY_TABLIC = [30, 60, 90, 120, 180, 240] as const;
export type KlasaTablicy = (typeof KLASY_TABLIC)[number];

type Pary = readonly (readonly [b: number, a: number])[];

/** Pary: najmniejsza szerokość i najmniejsza odległość osi prętów od powierzchni, mm. Dla R 240 z poprawką Ap1:2010. */
export const TABLICE: Record<'5.5' | '5.6', { pary: Record<KlasaTablicy, Pary>; kolumnaNaroza: number }> = {
  /** Belki swobodnie podparte. */
  '5.5': {
    pary: {
      30: [[80, 25], [120, 20], [160, 15], [200, 15]],
      60: [[120, 40], [160, 35], [200, 30], [300, 25]],
      90: [[150, 55], [200, 45], [300, 40], [400, 35]],
      120: [[200, 65], [240, 60], [300, 55], [500, 50]],
      180: [[240, 80], [300, 70], [400, 65], [600, 60]],
      240: [[280, 90], [350, 80], [500, 75], [700, 70]],
    },
    kolumnaNaroza: 2,
  },
  /** Belki ciągłe. */
  '5.6': {
    pary: {
      30: [[80, 15], [160, 12]],
      60: [[120, 25], [200, 12]],
      90: [[150, 35], [250, 25]],
      120: [[200, 45], [300, 35], [450, 35], [500, 30]],
      180: [[240, 60], [400, 50], [550, 50], [600, 40]],
      240: [[280, 75], [500, 60], [650, 60], [700, 50]],
    },
    kolumnaNaroza: 1,
  },
};

/**
 * Najmniejsza grubość środnika, klasa WA. Wybór klasy należy do kraju, 5.6.1(1), a załącznik krajowy z 2008 r. zaleca WA, najostrzejszą.
 */
export const SRODNIK_WA: Record<KlasaTablicy, number> = { 30: 80, 60: 100, 90: 110, 120: 130, 180: 150, 240: 170 };

/** Tablica 5.7: szerokość belki i środnika przy pierwszej podporze pośredniej, gdy skrajna podpora nie przenosi momentu, a ścinanie jest duże. */
export const PRZY_PODPORZE: Partial<Record<KlasaTablicy, number>> = { 120: 220, 180: 380, 240: 480 };

/** Odległość osi z tablicy dla szerokości `b`, liniowo między kolumnami, 5.2(12). null = belka za wąska. */
export function odlegloscOsi(tablica: '5.5' | '5.6', klasa: KlasaTablicy, b: number): number | null {
  const { [klasa]: pary } = TABLICE[tablica].pary;
  if (b < pary[0]![0]) return null;
  const i = pary.findIndex(([szerokosc]) => b <= szerokosc);
  if (i < 0) return pary.at(-1)![1];
  if (i === 0) return pary[0]![1];
  const [[b0, a0], [b1, a1]] = [pary[i - 1]!, pary[i]!];
  return a0 + ((a1 - a0) * (b - b0)) / (b1 - b0);
}

export interface BelkaWTablicy {
  uklad: 'swobodna' | 'ciagla';
  strony: 'trzy' | 'cztery';
  /** Szerokość na wysokości prętów, mm. */
  b: number;
  bw: number;
  h: number;
  /** Pole przekroju, mm². */
  Ac: number;
  /** Wysokość dolnej półki z połową skosu, gdy belka ma szerszą dolną półkę. */
  dEff: number | null;
  fck: number;
  wapienne: boolean;
  /** Średnia odległość osi prętów od najbliższej nagrzewanej powierzchni, mm. */
  a: number;
  /** Najmniejsza taka odległość pojedynczego pręta. */
  aMin: number;
  /** Odległość osi pręta narożnego od boku belki. */
  aBok: number;
  jednaWarstwa: boolean;
  /** Naprężenie w prętach w pożarze względem f_yk. Bez tego obowiązuje założenie tablic, 0,6. */
  wykorzystanie?: number;
  /** Tylko belka ciągła: czy zachodzi warunek tablicy 5.7 i czy górnych prętów wystarcza, 5.6.3(3). */
  duzeScinanie?: boolean;
  goraWystarcza?: boolean;
}

export interface WierszTablicy {
  klasa: KlasaTablicy;
  tablica: '5.5' | '5.6';
  spelnia: boolean;
  /** Wymagania po wszystkich poprawkach, mm. `a` i `aBok` są null, gdy belka jest za wąska. */
  bMin: number;
  a: number | null;
  aBok: number | null;
  /** O ile trzeba odsunąć pręty od powierzchni, mm. */
  brakujeOsi: number;
  /** Co poza położeniem prętów nie pasuje. Pusty, gdy wystarczy otulina. */
  brakuje: string | null;
}

export interface OdczytTablicy {
  klasa: KlasaTablicy | 0;
  wiersze: WierszTablicy[];
  temperaturaKrytyczna: number;
}

/** O ile grubiej trzeba osłonić pręty w betonie o wysokiej wytrzymałości, 6.4.3. null = tablice go nie obejmują. */
const mnoznikBetonu = (fck: number): number | null => (fck <= 50 ? 1 : fck <= 60 ? 1.1 : fck <= 80 ? 1.3 : null);

export const wTablicach = (fck: number): boolean => mnoznikBetonu(fck) !== null;

export function odczytajTablice(d: BelkaWTablicy, slad?: Krok[], klasaSladu?: KlasaTablicy): OdczytTablicy {
  const T = d.wykorzystanie === undefined ? 500 : Math.min(700, Math.max(350, temperaturaKrytyczna(d.wykorzystanie)));
  // W belce ciągłej odległość wolno tylko zwiększyć, bo ulgę norma daje belkom swobodnie podpartym.
  const deltaA = d.uklad === 'swobodna' ? 0.1 * (500 - T) : Math.max(0, 0.1 * (500 - T));
  const wiersze = KLASY_TABLIC.map((klasa) => wiersz(d, klasa, T, deltaA));
  const pierwszy = wiersze.findIndex((w) => !w.spelnia);
  const klasa = pierwszy === 0 ? 0 : wiersze[(pierwszy < 0 ? wiersze.length : pierwszy) - 1]!.klasa;
  if (slad) zapiszSlad(d, T, deltaA, wiersze.find((w) => w.klasa === (klasaSladu ?? (klasa || 30)))!, slad);
  return { klasa, wiersze, temperaturaKrytyczna: T };
}

function wiersz(d: BelkaWTablicy, klasa: KlasaTablicy, T: number, deltaA: number): WierszTablicy {
  // Od R 90 belka ciągła potrzebuje górnych prętów także dalej od podpory. Bez nich liczy się jak swobodnie podparta.
  const tablica = d.uklad === 'ciagla' && (klasa < 90 || d.goraWystarcza !== false) ? '5.6' : '5.5';
  const { pary, kolumnaNaroza } = TABLICE[tablica];
  const k = mnoznikBetonu(d.fck) ?? Infinity;
  const [najwezsza, aNajwezszej] = pary[klasa][0]!;
  const wapienne = d.wapienne ? 0.9 : 1;
  const bMin = najwezsza * wapienne + 2 * (k - 1) * aNajwezszej + (T < 400 ? 0.8 * (400 - T) : 0);
  const zTablicy = odlegloscOsi(tablica, klasa, d.b / wapienne);
  // W dwuteowej z szeroką dolną półką ciepło dochodzi do prętów także od góry półki, 5.6.1(6).
  const polka = d.dEff !== null && d.b > 1.4 * d.bw && d.b * d.dEff < 2 * bMin ** 2
    ? Math.max(1, 1.85 - (d.dEff / bMin) * Math.sqrt(d.bw / d.b)) : 1;
  const a = zTablicy === null ? null : Math.max(0, (zTablicy + deltaA) * k * polka);
  const naroze = d.jednaWarstwa && d.b <= pary[klasa][kolumnaNaroza]![0] ? 10 : 0;
  const aBok = a === null || naroze === 0 ? null : a + naroze;
  // Pojedynczy pręt, 5.2(17).
  const aPreta = d.jednaWarstwa ? odlegloscOsi(tablica, 30, d.b / wapienne) ?? Infinity : d.a / 2;

  const przyPodporze = d.uklad === 'ciagla' && d.duzeScinanie ? PRZY_PODPORZE[klasa] ?? 0 : 0;
  const srodnik = Math.max(SRODNIK_WA[klasa], przyPodporze, d.uklad === 'ciagla' && d.dEff !== null ? najwezsza : 0);
  const brakuje = d.b < Math.max(bMin, przyPodporze) ? `szerokość co najmniej ${pl(Math.max(bMin, przyPodporze))} mm`
    : d.bw < srodnik ? `środnik o grubości co najmniej ${pl(srodnik)} mm`
      : d.dEff !== null && d.dEff < bMin ? `dolna półka o wysokości co najmniej ${pl(bMin)} mm`
        : d.strony === 'cztery' && d.h < bMin ? `wysokość co najmniej ${pl(bMin)} mm`
          : d.strony === 'cztery' && d.Ac < 2 * bMin ** 2 ? `przekrój o polu co najmniej ${pl((2 * bMin ** 2) / 100)} cm²` : null;
  const brakujeOsi = Math.max(0, (a ?? 0) - d.a, (aBok ?? 0) - d.aBok, aPreta === Infinity ? 0 : aPreta - d.aMin);
  return { klasa, tablica, bMin, a, aBok, brakuje, brakujeOsi, spelnia: brakuje === null && a !== null && brakujeOsi < 1e-9 };
}

function zapiszSlad(d: BelkaWTablicy, T: number, deltaA: number, w: WierszTablicy, slad: Krok[]): void {
  const punkt = `tabl. ${w.tablica}`;
  slad.push(
    {
      symbol: 'b', punkt, jednostka: 'mm', wynik: d.b,
      opis: `Szerokość belki na wysokości prętów. Dla R ${w.klasa} potrzeba co najmniej ${pl(w.bMin)} mm.`,
      wzor: String.raw`b \ge b_{min}`, podstawienie: String.raw`${tex(d.b)} \ge ${tex(w.bMin)}`,
    },
    {
      symbol: 'a_m', punkt: '5.2(15) (5.5)', jednostka: 'mm', wynik: d.a,
      opis: 'Średnia odległość osi rozciąganych prętów od najbliższej nagrzewanej powierzchni. To nie jest otulina, bo liczy się oś pręta.',
      wzor: String.raw`a_m = \frac{\sum A_{s,i} \cdot a_i}{\sum A_{s,i}}`, podstawienie: tex(d.a),
    },
  );
  if (d.wykorzystanie !== undefined) {
    slad.push(
      {
        symbol: String.raw`\frac{\sigma_{s,fi}}{f_{yk}}`, punkt: '5.2(7) (5.2)', jednostka: '', wynik: d.wykorzystanie,
        opis: 'Jak mocno pręty są napięte podczas pożaru. Tablice zakładają 0,6.',
        wzor: String.raw`\frac{\sigma_{s,fi}}{f_{yk}} = \frac{E_{d,fi}}{E_d} \cdot \frac{A_{s,req}}{A_{s,prov}} \cdot \frac{1}{\gamma_S}`, podstawienie: tex(d.wykorzystanie, 3),
      },
      {
        symbol: String.raw`\theta_{cr}`, punkt: '5.2(6), rys. 5.1', jednostka: '°C', wynik: T,
        opis: 'Temperatura, przy której tak napięty pręt zacząłby płynąć. Słabiej napięty wytrzyma więcej.',
        wzor: String.raw`k_s(\theta_{cr}) = \frac{\sigma_{s,fi}}{f_{yk}}`, podstawienie: String.raw`k_s(${tex(T, 0)}) = ${tex(d.wykorzystanie, 3)}`,
      },
      {
        symbol: String.raw`\Delta a`, punkt: '5.2(7) (5.3)', jednostka: 'mm', wynik: deltaA,
        opis: d.uklad === 'swobodna' ? 'Poprawka odległości z tablicy. Ujemna, gdy pręty są napięte słabiej, niż zakłada tablica.'
          : 'Poprawka odległości z tablicy. W belce ciągłej tylko ją zwiększamy.',
        ...(d.uklad === 'swobodna'
          ? { wzor: String.raw`\Delta a = 0{,}1 \cdot (500 - \theta_{cr})`, podstawienie: String.raw`0{,}1 \cdot (500 - ${tex(T, 1)})` }
          : { wzor: String.raw`\Delta a = \max(0; 0{,}1 \cdot (500 - \theta_{cr}))`, podstawienie: String.raw`\max(0; 0{,}1 \cdot (500 - ${tex(T, 1)}))` }),
      },
    );
  }
  if (w.a !== null) {
    slad.push({
      symbol: 'a_{min}', punkt, jednostka: 'mm', wynik: w.a,
      opis: `Najmniejsza odległość osi dla R ${w.klasa}, po poprawkach. ${w.a <= d.a ? 'Pręty leżą dość głęboko.' : `Brakuje ${wGore(w.a - d.a, 1)} mm.`}`,
      wzor: String.raw`a_m \ge a_{min}`, podstawienie: String.raw`${tex(d.a)} \ge ${tex(w.a)}`,
    });
  }
  if (w.aBok !== null) {
    slad.push({
      symbol: 'a_{sd}', punkt: '5.6.1(8)', jednostka: 'mm', wynik: d.aBok,
      opis: `Pręt w narożu grzeje się z dwóch stron, więc od boku potrzebuje o 10 mm więcej. ${w.aBok <= d.aBok ? 'Tyle jest.' : `Brakuje ${wGore(w.aBok - d.aBok, 1)} mm.`}`,
      wzor: String.raw`a_{sd} \ge a_{min} + 10`, podstawienie: String.raw`${tex(d.aBok)} \ge ${tex(w.aBok)}`,
    });
  }
}

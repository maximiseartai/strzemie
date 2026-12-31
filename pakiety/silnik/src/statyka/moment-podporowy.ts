/**
 * Moment nad podporą pośrednią, 5.3.2.2(3) i (4). Rachunek opiera belkę na ostrzu, a prawdziwa podpora ma szerokość, więc szczyt z osi
 * w belce nie występuje. Załącznik krajowy niczego tu nie zmienia, bo tego punktu nie ma na liście wyborów krajowych.
 *
 * - Belka zespolona z podporą (żebro na podciągu, belka na słupie) łamie się dopiero w licu, więc liczy się moment w licu. Nie mniej niż 65%
 *   momentu, który byłby tam przy pełnym utwierdzeniu, liczonym na rozpiętości w świetle.
 * - Belka, która na podporze tylko leży, dostaje reakcję rozłożoną na całej szerokości. Szczyt maleje o F·t/8, a wykres jest tam parabolą.
 *
 * Każde zmniejszenie jest liniowe względem obciążeń, więc szukamy go w kombinacjach tak samo jak momentu, a nie odejmujemy od gotowej obwiedni.
 *
 * Z tego samego momentu w licu biorą się nośność, rysy i naprężenia, każde ze swoją kombinacją. Wzór (5.9) odejmuje obliczeniową reakcję od
 * obliczeniowego momentu, więc zmniejsza tylko nośność. Belka, która na podporze leży, ma w użytkowalności moment z osi, po bezpiecznej stronie.
 */
import { bezZrodel, Liczba, type Podstawione } from '../liczba.ts';
import { krotkieCzesciModelu } from '../tarcza/czesci.ts';
import type { Model } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { niosace, oparta, trzyma } from '../podpory.ts';
import { pl, tex } from '../zapis.ts';
import type { Krok, MomentPodpory, Obwiednia, Tablica } from '../wyniki.ts';
import type { Przypadek } from './belka.ts';
import { wyszukiwarka, type StanKombinacji, type Wyszukiwarka } from './kombinacje.ts';

/** Najmniejsza część momentu pełnego utwierdzenia, na którą zbroi się belkę zespoloną z podporą, 5.3.2.2(3). */
export const W_LICU = 0.65;

/** Podpora pośrednia, nad którą moment wolno zmniejszyć. */
export interface StrefaPodpory {
  id: string;
  /** Oś i oba lica, m. */
  x: number;
  od: number;
  do: number;
  zasada: MomentPodpory['zasada'];
  /** Przęsła w świetle po obu stronach. null = z tej strony jest wspornik albo zasada ich nie potrzebuje. */
  lewe: Przeslo | null;
  prawe: Przeslo | null;
}

/** Przęsło w świetle, od lica tej podpory do lica następnej, m. */
export interface Przeslo {
  odLica: number;
  doLica: number;
  /** Czy na drugim końcu belka może się obrócić, bo tam się kończy. */
  przegub: boolean;
}

const zaokraglij = (x: number): number => Math.round(x * 1e6) / 1e6;

export function strefyPodpor(model: Pick<Model, 'projekt' | 'geometria' | 'osPodpor'>): StrefaPodpory[] {
  const { belka } = model.projekt;
  const { dlugosc: L, przeguby = [] } = belka;
  const podpory = [...niosace(belka.podpory)].sort((a, b) => a.x - b.x);
  const oparcia = podpory.map((p) => oparcieWModelu(model, p));
  /** Od osi do lica, ale nie dalej niż do połowy drogi do sąsiada. */
  const polowa = (i: number): number => {
    const { x } = podpory[i]!;
    const sasiedzi = [podpory[i - 1]?.x, podpory[i + 1]?.x].filter((v) => v !== undefined);
    return Math.min(oparcia[i]!.odOsiDoLica_m, ...sasiedzi.map((v) => Math.abs(v - x) / 2));
  };
  // Teleskop przenosi moment i siłę poprzeczną, więc wykresu nie przerywa.
  const przerwy = przeguby.filter((g) => g.zwalnia.obrot || g.zwalnia.pion).map((g) => g.x);
  const przerwaMiedzy = (a: number, b: number) => przerwy.some((g) => g >= a && g <= b);

  return podpory.flatMap((p, i): StrefaPodpory[] => {
    const pol = polowa(i);
    if (oparcia[i]!.belkaBiegnieTylkoW !== null || pol <= 0 || przerwaMiedzy(p.x - pol, p.x + pol)) return [];
    const [od, dokad] = [zaokraglij(p.x - pol), zaokraglij(p.x + pol)];
    const zespolona = p.zespolona === true || trzyma(p.wiezy.obrot);
    const wolne = !przerwaMiedzy(podpory[i - 1]?.x ?? 0, podpory[i + 1]?.x ?? L);
    // Przy przegubie w przęśle nie wiadomo, czym jest pełne utwierdzenie, więc zostaje ostrożniejsza z zasad, a w utwierdzeniu moment z osi.
    if (zespolona && !wolne && trzyma(p.wiezy.obrot)) return [];
    const zasada = zespolona && wolne ? 'lico' : 'wierzcholek';
    const przeslo = (k: number, znak: 1 | -1): Przeslo | null => {
      const druga = podpory[k];
      if (!druga || zasada === 'wierzcholek') return null;
      const krancowa = !podpory[k + znak];
      return { odLica: znak > 0 ? dokad : od, doLica: zaokraglij(druga.x - znak * polowa(k)), przegub: krancowa && oparta(druga) };
    };
    return [{ id: p.id, x: p.x, od, do: dokad, zasada, lewe: przeslo(i - 1, -1), prawe: przeslo(i + 1, 1) }];
  });
}

/** Miejsca, które musi mieć siatka: lica i po jednym punkcie między licem a osią, bo przy nierównych przęsłach szczyt jest poza osią. */
export const stacjeStref = (strefy: readonly StrefaPodpory[]): number[] =>
  strefy.flatMap(({ x, od, do: dokad }) => [od, (od + x) / 2, (x + dokad) / 2, dokad]);

type Momenty = Pick<Obwiednia, 'Mmin' | 'Mmax'>;

/** Jeden układ zamiast wszystkich: najmniejszy i największy skutek to ta sama liczba. */
export const jedenUklad = (mnozniki: ArrayLike<number>): Pick<Wyszukiwarka, 'zakres' | 'uklad'> => ({
  zakres(skutki) {
    const suma = new Float64Array(skutki[0]?.length ?? 0);
    skutki.forEach((t, k) => { for (let i = 0; i < suma.length; i++) suma[i]! += mnozniki[k]! * t[i]!; });
    return { min: suma, max: suma };
  },
  uklad: (_, cel) => cel.set(mnozniki),
});

/**
 * Obwiednia z momentami, które przekroje naprawdę przenoszą. Bez podpory pośredniej oddaje tę samą.
 * @param uklady z czego wybrać najgorszy układ. Brak = ze wszystkich kombinacji stanu
 */
export function zmniejszNadPodporami<T extends Momenty>(
  model: Model, przypadki: readonly Przypadek[], obwiednia: T, stan: StanKombinacji = 'sgn', uklady?: Pick<Wyszukiwarka, 'zakres' | 'uklad'>,
): T & Pick<Obwiednia, 'nadPodporami'> {
  const { x } = model;
  const tarcze = model.strefyPodpor.length > 0 ? krotkieCzesciModelu(model) : [];
  const przyTarczy = (os: number): boolean => tarcze.some(({ od, do: dokad }) => Math.abs(od - os) < 1e-6 || Math.abs(dokad - os) < 1e-6);
  const strefy = model.strefyPodpor.filter((s) => s.zasada === 'lico' || (stan === 'sgn' && !przyTarczy(s.x)));
  if (strefy.length === 0) return obwiednia;
  const stacje = strefy.map((s) => [...x.keys()].filter((i) => x[i]! >= s.od - 1e-9 && x[i]! <= s.do + 1e-9));

  // Dla każdej strefy po kolei: moment w stacjach ze ściętym wierzchołkiem, a w licu dwa momenty pełnego utwierdzenia.
  const skutki = przypadki.map((p) => Float64Array.from(strefy.flatMap((s, k) => {
    if (s.zasada === 'lico') return [s.lewe, s.prawe].map((q) => (q ? momentUtwierdzenia(x, p.sily, q) : 0));
    const t = s.do - s.od;
    const R = p.reakcje.find((r) => r.idPodpory === s.id)!.R;
    return stacje[k]!.map((i) => p.sily.M[i]! + (R * (t / 2 - Math.abs(x[i]! - s.x)) ** 2) / (2 * t));
  })));
  const szukaj = uklady ?? wyszukiwarka(model, przypadki, stan);
  const { min, max } = szukaj.zakres(skutki);

  const MminWOsi = obwiednia.Mmin;
  const [Mmin, Mmax] = [MminWOsi.slice(), obwiednia.Mmax.slice()];
  let k = 0;
  const podpory = strefy.map((s, nr): MomentPodpory => {
    const wStrefie = stacje[nr]!;
    const [lewa, prawa] = [x.indexOf(zaokraglij(s.x)), x.lastIndexOf(zaokraglij(s.x))];
    const wOsi = Math.max(0, -MminWOsi[lewa]!, -MminWOsi[prawa]!);
    const wspolne = { idPodpory: s.id, x: s.x, od: s.od, do: s.do, zasada: s.zasada, wOsi };
    if (s.zasada === 'wierzcholek') {
      const osiowa = k + wStrefie.indexOf(MminWOsi[lewa]! <= MminWOsi[prawa]! ? lewa : prawa);
      for (const i of wStrefie) {
        // Tam, gdzie góra jest rozciągana w każdym układzie, tak samo maleje też najmniejszy z momentów.
        for (const [t, zmniejszony] of [[Mmin, min[k]!], [Mmax, max[k]!]] as const) if (t[i]! < 0) t[i] = Math.min(0, Math.max(t[i]!, zmniejszony));
        k++;
      }
      const mnozniki = new Float64Array(przypadki.length);
      szukaj.uklad(Float64Array.from(skutki, (q) => -q[osiowa]!), mnozniki);
      const reakcja = przypadki.reduce((suma, p, j) => suma + mnozniki[j]! * p.reakcje.find((r) => r.idPodpory === s.id)!.R, 0);
      return { ...wspolne, przyjety: Math.max(0, -Mmin[lewa]!, -Mmin[prawa]!), reakcja, najmniej: null };
    }
    const strona = (lico: number) => ({ lico: Math.max(0, -MminWOsi[lico]!), wLicuMax: Math.min(0, obwiednia.Mmax[lico]!), najmniej: W_LICU * Math.max(0, -min[k++]!) });
    const [zLewej, zPrawej] = [strona(wStrefie[0]!), strona(wStrefie.at(-1)!)];
    for (const i of wStrefie) {
      const { lico, wLicuMax, najmniej } = i <= lewa ? zLewej : zPrawej;
      Mmin[i] = -Math.max(najmniej, Math.min(lico, -MminWOsi[i]!));
      Mmax[i] = Math.max(wLicuMax, Mmax[i]!);
    }
    return {
      ...wspolne, przyjety: Math.max(0, ...wStrefie.map((i) => -Mmin[i]!)), reakcja: null,
      najmniej: Math.max(zLewej.najmniej, zPrawej.najmniej), lico: Math.max(zLewej.lico, zPrawej.lico),
    };
  });
  return { ...obwiednia, Mmin, Mmax, nadPodporami: { MminWOsi, podpory } };
}

export interface ZrodlaNadPodpora {
  readonly wOsi: Podstawione | null;
  readonly lico: Podstawione | null;
  readonly przyjety: (kroki: { readonly wOsi: Liczba; readonly lico: Liczba | null }) => Podstawione | null;
}

export function momentyWLicu({ idPodpory, lico, najmniej }: MomentPodpory) {
  if (lico === undefined || najmniej === null) throw new Error(`Podpora ${idPodpory} nie ma momentów w licach.`);

  return { lico_kNm: lico, najmniej_kNm: najmniej };
}

const bezUkladu = (podstawienie: string): Podstawione => bezZrodel('Ten układ obciążeń nie jest jeszcze rozpisany na pojedyncze obciążenia.', podstawienie);

/** Droga od momentu w osi do przyjętego. */
export function opiszMomentPodporowy(p: MomentPodpory, slad: Krok[], zrodla: ZrodlaNadPodpora | null = null): Krok {
  const t = p.do - p.od;
  // Moment w osi z tego samego układu co reakcja. Bywa trochę mniejszy od największego, bo o wyniku decydują oba.
  const moment_kNm = p.reakcja === null ? p.wOsi : p.przyjety + (p.reakcja * t) / 8;

  const wOsi: Krok = {
    symbol: String.raw`M_{\text{oś}}`, punkt: '5.4', jednostka: 'kNm', wynik: moment_kNm,
    opis: `Moment w osi podpory ${p.idPodpory}, gdyby belka leżała na ostrzu.`,
    wzor: String.raw`M_{\text{oś}} = |M(x_{\text{oś}})|`, ...(zrodla?.wOsi ?? bezUkladu(tex(moment_kNm, 2))),
  };

  const wspolne = { symbol: String.raw`M_{\text{podp}}`, jednostka: 'kNm', wynik: p.przyjety };

  if (p.reakcja !== null) {
    const przyjety: Krok = {
      ...wspolne, punkt: '5.3.2.2(4) (5.9)',
      opis: 'Belka leży na całej szerokości podpory, więc reakcja się rozkłada i ścina szczyt wykresu. t to szerokość podparcia, a F_Ed,sup reakcja w tym samym układzie obciążeń.',
      wzor: String.raw`M_{\text{podp}} = M_{\text{oś}} - \frac{F_{Ed,sup} \cdot t}{8}`,
      ...(zrodla?.przyjety({ wOsi: Liczba.zKroku(wOsi), lico: null }) ?? bezUkladu(String.raw`${tex(moment_kNm, 2)} - \frac{${tex(p.reakcja, 2)} \cdot ${tex(t, 3)}}{8}`)),
    };

    slad.push(wOsi, przyjety);

    return przyjety;
  }

  const { lico_kNm, najmniej_kNm } = momentyWLicu(p);

  const lico: Krok = {
    symbol: String.raw`M_{\text{lico}}`, punkt: '5.3.2.2(3)', jednostka: 'kNm', wynik: lico_kNm,
    opis: `Belka jest z podporą jednym betonem, więc może się złamać dopiero w jej licu, ${pl((1000 * t) / 2)} mm od osi. To większy z momentów w obu licach.`,
    wzor: String.raw`M_{\text{lico}} = \max(|M(x_{\text{oś}} - \frac{t}{2})|; |M(x_{\text{oś}} + \frac{t}{2})|)`,
    ...(zrodla?.lico ?? bezUkladu(String.raw`\max(|M(${tex(p.od, 3)})|; |M(${tex(p.do, 3)})|)`)),
  };

  const przyjety: Krok = {
    ...wspolne, punkt: '5.3.2.2(3)',
    opis: 'Nie mniej niż 65% momentu, który byłby w licu, gdyby przęsło w świetle było w nim w pełni utwierdzone.',
    wzor: String.raw`M_{\text{podp}} = \max(M_{\text{lico}}; 0{,}65 \cdot M_{\text{utw}})`,
    ...(zrodla?.przyjety({ wOsi: Liczba.zKroku(wOsi), lico: Liczba.zKroku(lico) }) ?? bezUkladu(String.raw`\max(${tex(lico_kNm, 2)}; 0{,}65 \cdot ${tex(najmniej_kNm / W_LICU, 2)})`)),
  };

  slad.push(wOsi, lico, przyjety);

  return przyjety;
}

/**
 * Moment w licu, gdy przęsło w świetle jest w nim w pełni utwierdzone, a na drugim końcu utwierdzone albo podparte przegubowo, kNm. Ujemny
 * rozciąga górę. Obciążenie poznajemy po tym, jak wykres momentów odchyla się od cięciwy, więc wzór pasuje do każdego.
 */
export function momentUtwierdzenia(x: Tablica, { M, V }: Przypadek['sily'], { odLica, doLica, przegub }: Przeslo): number {
  const l = doLica - odLica;
  if (l === 0) return 0;
  const [a, b] = [Math.min(odLica, doLica), Math.max(odLica, doLica)];
  const [Mod, Mdo] = [momentW(x, M, V, odLica), momentW(x, M, V, doLica)];
  // Pole wykresu belki swobodnej i jego moment statyczny względem lica, oba na odcinku o długości 1.
  let [pole, statyczny] = [0, 0];
  for (let i = 1; i < x.length; i++) {
    const [p, q] = [Math.max(x[i - 1]!, a), Math.min(x[i]!, b)];
    if (q <= p) continue;
    for (const [g, w] of GAUSS) {
      const v = (p + q) / 2 + (g * (q - p)) / 2;
      const ksi = (v - odLica) / l;
      const swobodny = hermite(x, M, V, i, v) - Mod * (1 - ksi) - Mdo * ksi;
      const waga = (w * (q - p)) / (2 * Math.abs(l));
      pole += waga * swobodny;
      statyczny += waga * swobodny * ksi;
    }
  }
  return przegub ? -3 * (pole - statyczny) : 6 * statyczny - 4 * pole;
}

const GAUSS = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]] as const;

/** Między stacjami moment od obciążenia liniowego jest wielomianem trzeciego stopnia, więc wartości i nachylenia na końcach dają go dokładnie. */
function hermite(x: Tablica, M: Tablica, V: Tablica, i: number, v: number): number {
  const h = x[i]! - x[i - 1]!;
  const u = (v - x[i - 1]!) / h;
  const [m0, m1] = [M[i - 1]!, M[i]!];
  return m0 + (m1 - m0) * u * u * (3 - 2 * u) + h * u * (1 - u) * (V[i - 1]! * (1 - u) - V[i]! * u);
}

export function momentW(x: Tablica, M: Tablica, V: Tablica, v: number): number {
  let i = 1;
  while (i < x.length - 1 && (x[i]! < v || x[i] === x[i - 1])) i++;
  return x[i] === x[i - 1] ? M[i]! : hermite(x, M, V, i, v);
}

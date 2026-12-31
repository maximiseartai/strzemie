/**
 * Rysy i ugięcie dwiema drogami, które podaje norma: uproszczoną, 7.3.3 i 7.4.2, i dokładną, 7.3.4 i 7.4.3. Uproszczona nie liczy ani rysy, ani
 * ugięcia, tylko mówi, kiedy nie trzeba ich liczyć. Obie dotyczą tego samego miejsca i momentu, więc wyniki można porównać.
 */
import { krokiNaprezen } from './naprezenia-kroki.ts';
import { modulPrzy } from './reologia-kroki.ts';
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import type { Model } from '../model.ts';
import { pl, skladPretow, tex, texKrotko as t, type Strona } from '../sgn/wspolne.ts';
import { silyBelki, type Przypadek } from '../statyka/belka.ts';
import type { Analiza, Krok, Sprawdzenie } from '../wyniki.ts';
import { miejsceRysy, sladSgu } from './index.ts';
import { naprezeniaUzytkowe } from './naprezenia.ts';
import { fazaI, przekrojSekcji } from './odpowiedz.ts';
import { warunkiStanu } from './pola.ts';
import { odwroc } from './rownowaga.ts';
import { przygotujUzytkowanie } from './uklady.ts';

/** Tablica 7.2N: naprężenie w stali, MPa, i największa średnica przy granicznej rysie 0,4, 0,3 i 0,2 mm. */
const TABLICA_72N = [[160, 40, 32, 25], [200, 32, 25, 16], [240, 20, 16, 12], [280, 16, 12, 8], [320, 12, 10, 6], [360, 10, 8, 5], [400, 8, 6, 4], [450, 6, 5, 0]] as const;
/** Wytrzymałość betonu na rozciąganie, dla której ją ułożono, MPa. */
const FCT_TABLICY = 2.9;
/** Rozkład naprężeń w betonie tuż przed rysą przy zginaniu, 7.3.2(2). W rozciąganej półce jest większy, więc 0,4 jest ostrożne. */
const KC = 0.4;

/**
 * Największa średnica z tablicy 7.2N, mm, z interpolacją między naprężeniami. Dla rysy spoza nagłówków bierze się węższą kolumnę.
 * null = naprężenie jest większe, niż przewiduje tablica, albo rysa węższa od 0,2 mm.
 */
export function sredniceZTablicy(sigmaS: number, wMax: number): number | null {
  const kolumna = wMax >= 0.4 ? 1 : wMax >= 0.3 ? 2 : wMax >= 0.2 ? 3 : null;
  if (kolumna === null) return null;
  const nr = TABLICA_72N.findIndex(([sigma]) => sigma >= sigmaS);
  if (nr < 0) return null;
  const [b, a] = [TABLICA_72N[nr]!, TABLICA_72N[Math.max(nr - 1, 0)]!];
  if (b[kolumna] === 0) return null;
  return nr === 0 ? b[kolumna] : a[kolumna] + ((b[kolumna] - a[kolumna]) * (sigmaS - a[0])) / (b[0] - a[0]);
}

export interface DrogaUproszczona {
  wartosc: number;
  granica: number;
  /** Czy norma pozwala na tym skończyć. Gdy nie, trzeba policzyć dokładnie, co jeszcze nie znaczy, że belka jest zła. */
  wystarcza: boolean;
  kroki: KrokZeZrodlem[];
}

export interface DwieDrogi {
  rodzaj: 'rysa' | 'ugiecie';
  /** Przęsło albo strona belki. */
  gdzie: string;
  /** null = tą drogą nie da się pójść. Dlaczego, mówi `powod`. */
  uproszczona: DrogaUproszczona | null;
  powod: string | null;
  /** Warunek, który program liczy zawsze. */
  dokladna: Sprawdzenie;
}

type Wynik = { model: Model; analiza: Pick<Analiza, 'sprawdzenia'>; zUkladu?: readonly Przypadek[] | undefined };

/** Pusta, gdy belka zgina się też w bok: uproszczenia normy są na zginanie w jednej płaszczyźnie. */
export function dwieDrogi({ model, analiza: { sprawdzenia }, zUkladu }: Wynik): DwieDrogi[] {
  const statyka = silyBelki(model, zUkladu);
  if (!statyka.ok || model.przestrzen) return [];
  const jest = (id: string) => sprawdzenia.find((s) => s.id === id);
  const dokladnaRysa = jest('sgu-rysa');
  const ugiecia = sprawdzenia.flatMap((dokladna): DwieDrogi[] => {
    const numer = /^sgu-ugiecie-(\d+)$/.exec(dokladna.id)?.[1];
    const s = numer === undefined ? undefined : jest(`sgu-smuklosc-${numer}`);
    if (!s) return [];
    const kroki = sladSgu(model, statyka.wartosc, s.id);
    const gdzie = dokladna.nazwa.replace(/^Ugięcie, /, '');
    return [kroki.length === 0 ? { rodzaj: 'ugiecie', gdzie, uproszczona: null, powod: 'Po stronie rozciąganej nie ma prętów albo belka nie jest zginana.', dokladna }
      : { rodzaj: 'ugiecie', gdzie, uproszczona: { wartosc: s.wartosc, granica: s.granica, wystarcza: s.wartosc <= s.granica, kroki: wgNormy('EC2-1-1:2008', kroki) }, powod: null, dokladna }];
  });
  return [...(dokladnaRysa ? [{ rodzaj: 'rysa' as const, dokladna: dokladnaRysa, ...rysaUproszczona(model, statyka.wartosc) }] : []), ...ugiecia];
}

/** Największa średnica prętów, przy której rysy nie trzeba liczyć, w miejscu z najszerszą rysą. */
function rysaUproszczona(model: Model, przypadki: readonly Przypadek[]): Pick<DwieDrogi, 'gdzie' | 'uproszczona' | 'powod'> {
  const { i, pole } = miejsceRysy(przygotujUzytkowanie(model, przypadki));
  if (pole.rysa[i] === 0) return { gdzie: 'cała belka', uproszczona: null, powod: 'Beton nie pęka pod obciążeniem prawie stałym, więc nie ma czego ograniczać.' };
  const M = pole.sily.M[i]!;
  const strona: Strona = M < 0 ? 'gora' : 'dol';
  const gdzie = `pręty ${strona === 'dol' ? 'dolne' : 'górne'}, x = ${pl(model.x[i]!, 2)} m`;
  const sekcja = model.sekcje[model.sekcjaStacji[i]!]!;
  const { prawo } = warunkiStanu(model, 'quasiStala');
  const alfaE = prawo.rodzaj === 'liniowe' ? prawo.alfaE : model.stal.Es / model.beton.Ecm;
  const { sigmaS } = naprezeniaUzytkowe(model, sekcja, M, alfaE, true);
  const NAZWY: Record<string, string> = { [String.raw`\alpha_e`]: 'Stal do betonu', 'x_{II}': 'Strefa ściskana w rysie', 'I_{II}': 'Moment bezwładności w rysie', [String.raw`\sigma_s`]: 'Naprężenie w prętach' };
  const moment: Krok = {
    symbol: 'M', nazwa: 'Moment od obciążenia prawie stałego', punkt: 'EN 1990, 6.5.3 (6.16b)', jednostka: 'kNm', wynik: Math.abs(M),
    opis: `W miejscu, w którym rysa jest najszersza, x = ${pl(model.x[i]!, 2)} m. Ten sam moment bierze dokładny rachunek.`, wzor: String.raw`M = M_{qp}(x)`, podstawienie: tex(Math.abs(M), 2),
  };
  const kroki: Krok[] = [moment];
  krokiNaprezen({ model, i, alfaE, zarysowany: true, modul: modulPrzy(model, alfaE) }, M, kroki);
  const potrzebne = [moment, ...kroki.filter((k) => NAZWY[k.symbol]).map((k) => ({ ...k, nazwa: NAZWY[k.symbol]! }))];

  const { wMax } = model.projekt.parametry;
  const zTablicy = sredniceZTablicy(sigmaS, wMax);
  if (zTablicy === null) {
    return { gdzie, uproszczona: null, powod: wMax < 0.2 ? 'Tablica zaczyna się od rysy 0,2 mm, a tu dopuszczalna jest węższa.' : `Naprężenie w prętach, ${pl(sigmaS)} MPa, jest większe, niż przewiduje tablica.` };
  }
  const prosto = przekrojSekcji(model, sekcja, strona);
  const przekroj = strona === 'dol' ? prosto : odwroc(prosto);
  const { h } = przekroj;
  const hcr = fazaI(przekroj, model.stal.Es / model.beton.Ecm).yc;
  const { fctm } = model.beton;
  // Norma mierzy tu d do zewnętrznego rzędu prętów, a nie do środka wszystkich.
  const doPretow = Math.min(...przekroj.prety.map((p) => p.y));
  const mnoznik = ((fctm / FCT_TABLICY) * KC * hcr) / (2 * doPretow);
  const granica = zTablicy * mnoznik;
  const srednica = Math.max(...skladPretow(model, sekcja, strona).map((s) => s.srednica));
  potrzebne.push({
    symbol: String.raw`\phi_s^*`, nazwa: 'Średnica z tablicy', punkt: '7.3.3(2), tabl. 7.2N', jednostka: 'mm', wynik: zTablicy,
    opis: `Największa średnica przy tym naprężeniu i rysie ${pl(wMax, 1)} mm. Między wierszami tablicy interpolujemy.`,
    wzor: String.raw`\phi_s^* = f(\sigma_s; w_{max})`, podstawienie: String.raw`f(${tex(sigmaS)}; ${t(wMax)})`,
  }, {
    symbol: 'h_{cr}', nazwa: 'Strefa rozciągana przed rysą', punkt: '7.3.3(2)', jednostka: 'mm', wynik: hcr,
    opis: 'Wysokość rozciąganej części przekroju, zanim beton pęknie. W prostokącie to prawie połowa wysokości.', wzor: String.raw`h_{cr} = h - x_I`, podstawienie: `${t(h)} - ${tex(h - hcr)}`,
  }, {
    symbol: String.raw`\phi_{s,max}`, nazwa: 'Największa średnica w tej belce', punkt: '7.3.3(2) (7.6N)', jednostka: 'mm', wynik: granica,
    opis: 'Tablicę ułożono dla jednej belki, więc wynik poprawia się na wytrzymałość betonu na rozciąganie, wysokość i położenie prętów. k_c = 0,4 przy zginaniu, a d mierzy się do zewnętrznego rzędu.',
    wzor: String.raw`\phi_{s,max} = \phi_s^* \cdot \frac{f_{ctm}}{2{,}9} \cdot \frac{k_c \cdot h_{cr}}{2 \cdot (h - d)}`,
    podstawienie: String.raw`${tex(zTablicy)} \cdot \frac{${tex(fctm, 2)}}{2{,}9} \cdot \frac{0{,}4 \cdot ${tex(hcr)}}{2 \cdot (${t(h)} - ${t(h - doPretow, 1)})}`,
  });
  return { gdzie, powod: null, uproszczona: { wartosc: srednica, granica, wystarcza: srednica <= granica * (1 + 1e-9), kroki: wgNormy('EC2-1-1:2008', potrzebne) } };
}

/**
 * Rysy prostopadłe wg 7.3: szerokość wk, największy rozstaw i zbrojenie minimalne.
 * Wewnątrz modułu przekrój jest zwrócony stroną rozciąganą w dół, `y` liczymy od krawędzi rozciąganej. N, mm, MPa.
 */
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import type { Geometria } from '../przekroj/geometria.ts';
import type { KlasaEkspozycji } from '../schemat.ts';
import { calaSzerokosc, przyRozciaganiu, wysiegi, wysiegWspolpracujacy } from '../przekroj/wspolpraca.ts';
import { pl, polePretow, tex, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import { fazaI, przekrojSekcji } from './odpowiedz.ts';
import { odwroc, type PrzekrojZelbetowy } from './rownowaga.ts';

/** Tablica 7.1N, którą przyjmuje polski załącznik, mm. Dla X0 i XC1 chodzi tylko o wygląd. */
export const W_MAX_PL: Record<KlasaEkspozycji, number> = {
  X0: 0.4, XC1: 0.4, XC2: 0.3, XC3: 0.3, XC4: 0.3, XD1: 0.3, XD2: 0.3, XD3: 0.3, XS1: 0.3, XS2: 0.3, XS3: 0.3,
};

/** Współczynnik kt ze wzoru (7.9). */
export const KT = { krotkotrwale: 0.6, dlugotrwale: 0.4 } as const;

// --- Wzory normy ---

/** Wysokość betonu, który pręty wciągają do współpracy przy rozciąganiu, 7.3.2(3). */
export function wysokoscEfektywna({ h, d, x }: { h: number; d: number; x: number }, slad?: Krok[]): number {
  const wynik = Math.min(2.5 * (h - d), (h - x) / 3, h / 2);
  slad?.push({
    symbol: 'h_{c,ef}', punkt: '7.3.2(3)', jednostka: 'mm', wynik,
    opis: 'Wysokość pasa betonu wokół prętów, który razem z nimi się rozciąga.',
    wzor: String.raw`h_{c,ef} = \min\left(2{,}5(h-d);\ \frac{h-x}{3};\ \frac{h}{2}\right)`,
    podstawienie: String.raw`\min\left(2{,}5 \cdot (${tex(h, 0)}-${tex(d)});\ \frac{${tex(h, 0)}-${tex(x)}}{3};\ \frac{${tex(h, 0)}}{2}\right)`,
  });
  return wynik;
}

/**
 * Największy rozstaw rys (7.11).
 * @param k2 0,5 przy zginaniu, 1,0 przy rozciąganiu
 */
export function rozstawRys(
  { c, fi, ro, zebrowane, k2 = 0.5 }: { c: number; fi: number; ro: number; zebrowane: boolean; k2?: number }, slad?: Krok[],
): number {
  const k1 = zebrowane ? 0.8 : 1.6;
  const wynik = 3.4 * c + (0.425 * k1 * k2 * fi) / ro;
  slad?.push({
    symbol: 's_{r,max}', punkt: '7.3.4(3) (7.11)', jednostka: 'mm', wynik,
    opis: 'Największy rozstaw rys. Im cieńsze pręty i im jest ich więcej, tym rysy są gęstsze i węższe.',
    wzor: String.raw`s_{r,max} = 3{,}4 \cdot c + 0{,}425 \cdot k_1 \cdot k_2 \cdot \frac{\phi}{\rho_{p,eff}}`,
    podstawienie: String.raw`3{,}4 \cdot ${tex(c)} + 0{,}425 \cdot ${tex(k1)} \cdot ${tex(k2)} \cdot \frac{${tex(fi)}}{${tex(ro, 4)}}`,
  });
  return wynik;
}

interface DaneOdksztalcenia {
  /** Wydłużenie stali w rysie. Do granicy plastyczności równa się σs / Es. */
  epsS: number;
  kt: number;
  fctEff: number;
  ro: number;
  /** Es / Ecm, bez pełzania. */
  alfaE: number;
  Es: number;
}

/** Różnica średnich wydłużeń stali i betonu między rysami (7.9). */
export function roznicaOdksztalcen({ epsS, kt, fctEff, ro, alfaE, Es }: DaneOdksztalcenia, slad?: Krok[]): number {
  const wynik = Math.max(epsS - ((kt * fctEff) / (ro * Es)) * (1 + alfaE * ro), 0.6 * epsS);
  slad?.push({
    symbol: String.raw`\varepsilon_{sm}-\varepsilon_{cm}`, punkt: '7.3.4(2) (7.9)', jednostka: '‰', wynik: wynik * 1000,
    opis: 'O tyle bardziej wydłuża się stal niż beton między rysami. Ta różnica zbiera się w rysie.',
    wzor: String.raw`\varepsilon_{sm}-\varepsilon_{cm} = \max\left(\frac{\sigma_s - k_t \frac{f_{ct,eff}}{\rho_{p,eff}}(1+\alpha_e \rho_{p,eff})}{E_s};\ 0{,}6\frac{\sigma_s}{E_s}\right)`,
    podstawienie: String.raw`\max\left(\frac{${tex(epsS * Es)} - ${tex(kt)} \cdot \frac{${tex(fctEff, 2)}}{${tex(ro, 4)}} \cdot (1 + ${tex(alfaE, 2)} \cdot ${tex(ro, 4)})}{${tex(Es, 0)}};\ 0{,}6 \cdot \frac{${tex(epsS * Es)}}{${tex(Es, 0)}}\right)`,
  });
  return wynik;
}

/** Współczynnik rozkładu naprężeń dla środnika i prostokąta (7.2). `sigmaC` to średnie naprężenie części, ściskanie dodatnie. */
export function kcSrodnika(sigmaC: number, h: number, fctEff: number): number {
  const hGw = Math.min(h, 1000);
  const k1 = sigmaC > 0 ? 1.5 : (2 * hGw) / (3 * h);
  return Math.min(1, 0.4 * (1 - sigmaC / (k1 * (h / hGw) * fctEff)));
}

/** To samo dla półki rozciąganej (7.3). `Fcr` to siła w półce tuż przed zarysowaniem. */
export const kcPolki = (Fcr: number, Act: number, fctEff: number): number => Math.max(0.5, (0.9 * Fcr) / (Act * fctEff));

/** Wpływ nierównomiernych naprężeń własnych: wysokość środnika albo szerokość półki, mm. */
export const kWymiaru = (wymiar: number): number => 1 - 0.35 * Math.min(1, Math.max(0, (wymiar - 300) / 500));

export const asMinCzesci = (kc: number, k: number, fctEff: number, Act: number, sigmaS: number): number => (kc * k * fctEff * Act) / sigmaS;

// --- Przekrój belki ---

/** Pręty od krawędzi rozciąganej do kolejnej warstwy włącznie. */
interface Warstwa {
  y: number;
  As: number;
  /** Średnica zastępcza (7.12). */
  fi: number;
  /** Otulina prętów podłużnych. */
  c: number;
  /** Największy odstęp osiowy sąsiednich prętów. */
  odstep: number;
  /** Szerokość zajęta przez pręty, od osi do osi. */
  szerokosc: number;
}

export interface GeometriaRys {
  przekroj: PrzekrojZelbetowy;
  d: number;
  warstwy: Warstwa[];
  zebrowane: boolean;
  fctm: number;
  Es: number;
  alfaE: number;
  /** Szerokość rozciąganej półki, na której pręty mają pilnować rys, mm: współpracująca, 9.2.1.2(2). Brak = cała szerokość betonu. */
  szerokoscPolki?: number;
}

/** Szerokość współpracująca rozciąganej półki w tej sekcji, mm. Sekcja może sięgać kilku podpór, więc liczy się najszersza. */
export function szerokoscRozciaganejPolki({ projekt: { przekroj }, rozpietosci }: Model, sekcja: Pick<Sekcja, 'odX' | 'doX'>, strona: Strona): number | null {
  const q = wysiegi(przekroj).find((p) => p.strona === strona && p.b > 0);
  if (!q) return null;
  const tutaj = rozpietosci.filter((r) => r.odX < sekcja.doX && r.doX > sekcja.odX);
  return calaSzerokosc(q, Math.max(...tutaj.map((r) => wysiegWspolpracujacy(q.b, przyRozciaganiu(strona, r))), 0));
}

/** Pręt zagęszcza rysy najwyżej tak daleko od siebie, 7.3.4(3), rys. 7.2. Tyle samo może mieć odstęp dwóch prętów. */
export const zasiegPreta = (c: number, fi: number): number => 5 * (c + fi / 2);

export function geometriaRys(model: Model, sekcja: Sekcja, strona: Strona): GeometriaRys {
  const prosto = przekrojSekcji(model, sekcja, strona);
  const { h } = prosto;
  const prety = sekcja.prety.map((p) => ({ ...p, y: strona === 'dol' ? p.y : h - p.y })).sort((a, b) => a.y - b.y);
  const warstwy = [...new Set(prety.map((p) => p.y))].map((y): Warstwa => {
    const zebrane = prety.filter((p) => p.y <= y);
    const z = zebrane.map((p) => p.z).sort((a, b) => a - b);
    const suma = (f: (p: (typeof zebrane)[number]) => number) => zebrane.reduce((s, p) => s + f(p), 0);
    return {
      y,
      As: suma((p) => p.As),
      fi: suma((p) => p.srednica ** 2) / suma((p) => p.srednica),
      c: Math.min(...zebrane.map((p) => p.y - p.srednica / 2)),
      odstep: z.length === 1 ? model.geometria.bw : Math.max(...z.slice(1).map((v, i) => v - z[i]!)),
      szerokosc: z[z.length - 1]! - z[0]!,
    };
  });
  const szerokoscPolki = szerokoscRozciaganejPolki(model, sekcja, strona);
  return {
    ...(szerokoscPolki !== null && { szerokoscPolki }),
    przekroj: strona === 'dol' ? prosto : odwroc(prosto),
    d: wysokoscUzyteczna(model, sekcja, strona),
    warstwy, zebrowane: model.stal.zebrowana, fctm: model.beton.fctm, Es: model.stal.Es,
    alfaE: model.stal.Es / model.beton.Ecm,
  };
}

/** Część rozciąganej półki, której pręty nie obejmują, mm: ile trzeba pilnować, ile pilnują i jaki odstęp prętów wystarczy. */
export interface LukaWPolce {
  szerokosc: number;
  zasieg: number;
  coIle: number;
}

/** null = pręty przy krawędzi sięgają całej współpracującej półki. @param w pręty, które się liczą. Brak = te przy samej krawędzi. */
export function lukaWPolce({ szerokoscPolki, warstwy }: Pick<GeometriaRys, 'szerokoscPolki' | 'warstwy'>, w = warstwy[0]): LukaWPolce | null {
  if (szerokoscPolki === undefined || !w) return null;
  const coIle = zasiegPreta(w.c, w.fi);
  const zasieg = w.szerokosc + coIle;
  return szerokoscPolki > zasieg + 1e-6 ? { szerokosc: szerokoscPolki, zasieg, coIle } : null;
}

export interface Rysa {
  /** Szerokość wk, mm. */
  w: number;
  /** Największy rozstaw, mm. */
  srMax: number;
  /** Podane, gdy najszersza rysa jest w półce poza zasięgiem prętów. */
  bezPretow?: LukaWPolce;
}

/** Stosunek największego rozstawu rys do średniego: normowe sr,max powstało jako 1,7·sr,m. */
export const ROZSTAW_MAX_DO_SREDNIEGO = 1.7;

/**
 * Szerokość rysy w zarysowanym przekroju (7.8).
 * Wzór normy obowiązuje, dopóki stal jest sprężysta. Dalej liczymy z wydłużenia stali zamiast z naprężenia, żeby rysa
 * w próbie rosła razem z płynięciem prętów.
 * @param yOsi oś obojętna od krawędzi rozciąganej
 * @param odksztalcenieNa wydłużenie na wysokości `y`
 * @param k2 0,5 przy zginaniu, do 1,0, gdy cały przekrój jest rozciągany, (7.13)
 */
export function szerokoscRysy(g: GeometriaRys, yOsi: number, odksztalcenieNa: (y: number) => number, kt: number, slad?: Krok[], k2 = 0.5): Rysa {
  const { h, pasma } = g.przekroj;
  const x = h - yOsi;
  const hc = g.d > 0 ? wysokoscEfektywna({ h, d: g.d, x }, slad) : Math.min(yOsi / 3, h / 2);
  let w: Warstwa | undefined;
  for (const kolejna of g.warstwy) if (kolejna.y <= hc) w = kolejna;
  if (!w) {
    // Bez prętów przy krawędzi nic nie zagęszcza rys, zostaje ograniczenie z 7.3.4(3).
    const srMax = 1.3 * yOsi;
    return { srMax, w: srMax * Math.max(0, odksztalcenieNa(0)) };
  }
  const { As, fi, c, odstep } = w;
  const zasieg = zasiegPreta(c, fi);
  let AcEff = 0;
  for (const { y0, y1, b } of pasma) {
    // Pręty stoją tylko w środniku, więc szeroką półkę liczymy do zasięgu ich wpływu.
    if (y0 < hc) AcEff += Math.min(b, w.szerokosc + zasieg) * (Math.min(y1, hc) - y0);
  }
  const ro = As / AcEff;
  slad?.push({
    symbol: String.raw`\rho_{p,eff}`, punkt: '7.3.4(2) (7.10)', jednostka: '', wynik: ro,
    opis: 'Stopień zbrojenia pasa betonu wokół prętów.',
    wzor: String.raw`\rho_{p,eff} = \frac{A_s}{A_{c,eff}}`,
    podstawienie: String.raw`\frac{${tex(As, 0)}}{${tex(AcEff, 0)}}`,
  });
  let srMax: number;
  if (odstep > zasieg) {
    srMax = 1.3 * yOsi;
    slad?.push({
      symbol: 's_{r,max}', punkt: '7.3.4(3) (7.14)', jednostka: 'mm', wynik: srMax,
      opis: `Pręty stoją rzadziej niż co 5(c + φ/2) = ${zasieg.toFixed(0)} mm, więc rysy między nimi rozchodzą się szerzej i obowiązuje większy rozstaw.`,
      wzor: String.raw`s_{r,max} = 1{,}3 \cdot (h - x)`,
      podstawienie: String.raw`1{,}3 \cdot (${tex(h, 0)} - ${tex(x)})`,
    });
  } else {
    srMax = rozstawRys({ c, fi, ro, zebrowane: g.zebrowane, k2 }, slad);
  }
  const roznica = roznicaOdksztalcen(
    { epsS: Math.max(0, odksztalcenieNa(g.warstwy[0]!.y)), kt, fctEff: g.fctm, ro, alfaE: g.alfaE, Es: g.Es }, slad,
  );
  const szerokosc = srMax * roznica;
  slad?.push({
    symbol: 'w_k', punkt: '7.3.4(1) (7.8)', jednostka: 'mm', wynik: szerokosc,
    opis: 'Obliczeniowa szerokość rysy przy powierzchni betonu.',
    wzor: String.raw`w_k = s_{r,max} \cdot (\varepsilon_{sm}-\varepsilon_{cm})`,
    podstawienie: String.raw`${tex(srMax)} \cdot ${tex(roznica * 1000, 3)} \cdot 10^{-3}`,
  });
  const bezPretow = lukaWPolce(g, w);
  const wPolce = 1.3 * yOsi;
  if (!bezPretow || wPolce <= srMax) return { w: szerokosc, srMax };
  // W tej części półki nie ma prętów, które zagęściłyby rysy, więc jedna zbiera wydłużenie z długiego odcinka.
  const szersza = wPolce * roznica;
  slad?.push({
    symbol: 's_{r,max}', punkt: '7.3.4(3) (7.14)', jednostka: 'mm', wynik: wPolce,
    opis: `Rozciągana półka współpracuje na ${pl(bezPretow.szerokosc)} mm, a pręty zagęszczają rysy tylko na ${pl(bezPretow.zasieg)} mm: tyle zajmują i jeszcze po 2,5(c + φ/2) z każdej strony. Dalej rysy są rzadsze.`,
    wzor: String.raw`s_{r,max} = 1{,}3 \cdot (h - x)`, podstawienie: String.raw`1{,}3 \cdot (${tex(h, 0)} - ${tex(x)})`,
  }, {
    symbol: 'w_k', punkt: '7.3.4(1), (3) (7.8)', jednostka: 'mm', wynik: szersza,
    opis: 'Szerokość rysy w półce, poza zasięgiem prętów. Jest większa niż przy prętach, więc to ona decyduje.',
    wzor: String.raw`w_k = s_{r,max} \cdot (\varepsilon_{sm}-\varepsilon_{cm})`, podstawienie: String.raw`${tex(wPolce)} \cdot ${tex(roznica * 1000, 3)} \cdot 10^{-3}`,
  });
  return { w: szersza, srMax, bezPretow };
}

export interface ZbrojenieMinimalne {
  /** mm². */
  AsMin: number;
  As: number;
}

/** Część przekroju, dla której (7.1) liczy się osobno. `y` od krawędzi rozciąganej, `polka` to jej szerokość. */
interface CzescRozciagana {
  y0: number;
  y1: number;
  polka: number | null;
}

/** Półki i środnik między nimi, od krawędzi rozciąganej. Prostokąt i trapez to jedna część. */
function podzialNaCzesci({ h, polki }: Geometria, strona: Strona): CzescRozciagana[] {
  const polozone = polki.map((p) => ({ polka: p.b, ...(strona === 'dol' ? { y0: p.y0, y1: p.y1 } : { y0: h - p.y1, y1: h - p.y0 }) }))
    .sort((a, b) => a.y0 - b.y0);
  const od = polozone.find((p) => p.y0 === 0)?.y1 ?? 0;
  const dokad = polozone.find((p) => p.y0 > 0)?.y0 ?? h;
  return [...polozone, { y0: od, y1: dokad, polka: null }].sort((a, b) => a.y0 - b.y0);
}

/**
 * Najmniejsze zbrojenie, które przejmie siłę z pękającego betonu, 7.3.2 (7.1).
 * Przyjmujemy σs = fyk, jak pozwala 7.3.2(2). Ograniczenie szerokości rysy sprawdza osobno wzór (7.8).
 */
export function zbrojenieMinimalne(model: Model, sekcja: Sekcja, strona: Strona, slad?: Krok[]): ZbrojenieMinimalne {
  const prosto = przekrojSekcji(model, sekcja, strona);
  const { h, pasma, prety } = strona === 'dol' ? prosto : odwroc(prosto);
  // Rysa może się pojawić i po latach, gdy beton jest już mocny, więc młody wiek nie zmniejsza zbrojenia.
  const { fctm, Ecm } = model.beton28;
  const { fyk, Es } = model.stal;
  const { yc } = fazaI({ h, pasma, prety }, Es / Ecm);
  let AsMin = 0;
  const czesci = podzialNaCzesci(pracujacy(model, sekcja, strona), strona);
  const { otwor } = model.geometria;
  for (const { y0, y1, polka } of czesci) {
    if (y0 >= yc) continue;
    const srednie = (od: number, dokad: number) => fctm * (1 - (od + dokad) / 2 / yc);
    let Act = 0;
    let Fcr = 0;
    for (const q of pasma) {
      const [od, dokad] = [Math.max(q.y0, y0), Math.min(q.y1, y1, yc)];
      if (dokad <= od) continue;
      const pole = q.b * (dokad - od);
      Act += pole;
      Fcr += srednie(od, dokad) * pole;
    }
    // Bez półek średnie naprężenie to siła podłużna przez pole, czyli zero.
    const kc = polka !== null ? kcPolki(Fcr, Act, fctm) : kcSrodnika(czesci.length === 1 ? 0 : -srednie(y0, y1), h, fctm);
    const k = kWymiaru(polka ?? h);
    const nazwa = polka !== null ? (otwor ? 'rozciąganą płytę' : 'rozciąganą półkę') : czesci.length === 1 ? 'przekrój' : otwor ? 'obie ścianki' : 'środnik';
    const czesc = asMinCzesci(kc, k, fctm, Act, fyk);
    AsMin += czesc;
    slad?.push({
      symbol: 'A_{s,min}', punkt: '7.3.2(2) (7.1)', jednostka: 'mm²', wynik: czesc,
      opis: `Gdy beton pęka, siłę, którą niósł, muszą od razu przejąć pręty. Tyle stali potrzeba na ${nazwa}.`,
      wzor: String.raw`A_{s,min} = \frac{k_c \cdot k \cdot f_{ct,eff} \cdot A_{ct}}{\sigma_s}`,
      podstawienie: String.raw`\frac{${tex(kc, 3)} \cdot ${tex(k, 2)} \cdot ${tex(fctm, 2)} \cdot ${tex(Act, 0)}}{${tex(fyk, 0)}}`,
    });
  }
  return { AsMin, As: polePretow(model, sekcja, strona) };
}

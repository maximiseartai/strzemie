/**
 * Ugięcie od chwili obciążenia do 50 lat: ile pojawia się od razu, ile dokłada pełzanie, a ile skurcz.
 *
 * Końcowa wartość to ta sama, którą porównuje z granicą sprawdzenie ugięcia, liczona tą samą drogą. Zmieniają się tylko współczynnik
 * pełzania φ(t), skurcz ε_cs(t) i pomoc betonu między rysami. Prawdziwa belka różni się od każdego rachunku, więc obok wartości stoi zakres.
 */
import { DOMYSLNE } from '../domyslne.ts';
import type { Model } from '../model.ts';
import { pl } from '../sgn/wspolne.ts';
import { silyBelki } from '../statyka/belka.ts';
import type { PolaStanu, Tablica, WynikAnalizy } from '../wyniki.ts';
import { najgorszeUgiecia } from './index.ts';
import { BETA } from './krzywizna.ts';
import { krzywiznaTemperatury, krzywiznaTemperaturyWBok, polaWarunkow, warunkiStanu } from './pola.ts';
import { dlugotrwale, pelzanie, skurcz } from './reologia.ts';
import { ugiecieWMiejscu, type UgieciePrzesla } from './ugiecia.ts';
import { przygotujUzytkowanie, type UkladUgiecia } from './uklady.ts';

const ROK = 365;
/** Dni od obciążenia. Prawie wszystko dzieje się w pierwszym roku, więc na początku są gęściej. */
export const CZASY: readonly number[] = [0, 3, 7, 14, 28, 90, 180, ROK, 2 * ROK, 5 * ROK, 10 * ROK, 50 * ROK];

/** W tyle dni beton między rysami traci połowę pomocy: od β = 1 do 0,5. Norma podaje same końce, czas pochodzi z badań, research/12, 4.2. */
const DNI_POMOCY = 30;

/** Koniec pielęgnacji betonu, dni. Od niego beton wysycha i się kurczy. */
const KONIEC_PIELEGNACJI = 3;

/**
 * Rozrzut wielkości, od których zależy ugięcie: 5% i 95% wartości. Współczynnik zmienności pełzania to 20% (zał. B, B.1), skurczu 30%
 * (3.1.4(6), tablica 3.2), a wytrzymałość na rozciąganie ma kwantyle 0,7 i 1,3 średniej (tablica 3.1).
 */
const KWANTYL = 1.645;
const ROZRZUT = { phi: KWANTYL * 0.2, epsCs: KWANTYL * 0.3, fctm: 0.3 } as const;

export interface CzescWCzasie {
  /** Numer części belki od lewej, jak w `sgu-ugiecie-1`. */
  numer: number;
  /** Miejsce największego ugięcia, m. */
  x: number;
  granica: number;
  /** Wartość ze sprawdzenia: po nieskończonym czasie, mm. */
  koncowe: number;
  /** Ugięcie w kolejnych chwilach, mm. */
  w: number[];
  /** Zakres, w którym mieści się 9 na 10 belek, o ile rację ma sam sposób liczenia. */
  od: number[];
  do: number[];
  /** Z czego się składa: sprężyste zaraz po obciążeniu, a potem przyrost od pełzania i od skurczu. */
  odRazu: number;
  odPelzania: number[];
  odSkurczu: number[];
  /**
   * Ugięcie całej belki w kolejnych chwilach, mm, w stacjach `model.x` i ze znakami jak w `PolaStanu.ugiecie`, w układzie obciążeń, który
   * najbardziej wygina tę część. Strzałka odwrotna nie jest odjęta, bo to kształt wygięcia, a nie położenie szalunku.
   */
  ksztalt?: Tablica[];
  /** To samo w bok. Tylko w belce, która wygina się też w bok. */
  ksztaltBok?: Tablica[];
}

export interface UgiecieWCzasie {
  /** Dni od obciążenia. */
  czasy: number[];
  czesci: CzescWCzasie[];
  zdanie: string;
  zalozenia: string[];
}

/** Czego użyć zamiast wielkości z normy, np. pełzania i skurczu zmierzonych na próbkach. `t` w dniach od obciążenia. */
export interface OpcjeCzasu {
  czasy?: readonly number[];
  phi?: (t: number) => number;
  epsCs?: (t: number) => number;
}

/** Liczone na żądanie, bo to kilkadziesiąt razy ugięcie. null = belki nie da się policzyć. */
export function ugiecieWCzasie({ model, zUkladu }: Pick<Extract<WynikAnalizy, { ok: true }>, 'model' | 'zUkladu'>, opcje: OpcjeCzasu = {}): UgiecieWCzasie | null {
  const statyka = silyBelki(model, zUkladu);
  if (!statyka.ok) return null;
  const przypadki = statyka.wartosc;
  const czasy = [...(opcje.czasy ?? CZASY)];
  const u = przygotujUzytkowanie(model, przypadki);
  const strzalka = model.projekt.belka.strzalkaOdwrotna ?? DOMYSLNE.strzalkaOdwrotna;
  const { phi, epsCs } = { ...wedlugNormy(model), ...opcje };
  const udzial = (uklad: UkladUgiecia) => (id: string) => uklad.mnozniki[przypadki.findIndex((p) => p.idObciazenia === id)] ?? 0;

  const czesci = najgorszeUgiecia(u).przesla.map((przeslo): CzescWCzasie => {
    const { uklad } = przeslo;
    const polaW = (t: number, z: Partial<Record<keyof typeof ROZRZUT, number>> = {}): PolaStanu =>
      policz(model, uklad, udzial(uklad), {
        phi: phi(t) * (z.phi ?? 1), epsCs: epsCs(t) * (z.epsCs ?? 1), beta: BETA.krotkotrwale - (BETA.krotkotrwale - BETA.dlugotrwale) * Math.min(1, t / DNI_POMOCY), rozciaganie: z.fctm ?? 1,
      });
    const licz = (...o: Parameters<typeof polaW>): number => wartosc(model, przeslo, strzalka, polaW(...o));
    const wSprawdzeniu = Math.abs(przeslo.w);
    const odRazu = licz(0, { epsCs: 0 });
    const kolejne = czasy.map((t) => polaW(t));
    const w = kolejne.map((pola) => wartosc(model, przeslo, strzalka, pola));
    const bezSkurczu = czasy.map((t) => licz(t, { epsCs: 0 }));
    // Wielkości są od siebie niezależne, więc ich skutki składamy jak odchylenia, pierwiastkiem z sumy kwadratów.
    const odchylenie = (i: number, strona: 1 | -1): number => Math.hypot(...(['phi', 'epsCs', 'fctm'] as const).flatMap((co) =>
      [1, -1].map((znak) => Math.max(0, strona * (licz(czasy[i]!, { [co]: 1 + znak * ROZRZUT[co] }) - w[i]!)))));
    return {
      numer: przeslo.numer, x: model.x[przeslo.stacja]!, granica: przeslo.granica, koncowe: wSprawdzeniu, w,
      od: czasy.map((_, i) => w[i]! - odchylenie(i, -1)), do: czasy.map((_, i) => w[i]! + odchylenie(i, 1)),
      odRazu, odPelzania: bezSkurczu.map((v) => v - odRazu), odSkurczu: w.map((v, i) => v - bezSkurczu[i]!),
      ksztalt: kolejne.map((q) => q.ugiecie), ...(kolejne[0]?.bok && { ksztaltBok: kolejne.map((q) => q.bok!.ugiecie) }),
    };
  });
  return { czasy, czesci, zdanie: zdanie(czasy, czesci), zalozenia: zalozenia(model) };
}

/** Pełzanie i skurcz z załącznika B, w dniach od obciążenia. */
function wedlugNormy({ projekt: { srodowisko: { wiekObciazenia: t0, wilgotnosc: RH }, materialy }, beton28: beton, geometria }: Model): Required<Pick<OpcjeCzasu, 'phi' | 'epsCs'>> {
  const wspolne = { RH, h0: (2 * geometria.A) / geometria.uWysychania, cement: materialy.cement ?? DOMYSLNE.cement };
  const ts = Math.min(KONIEC_PIELEGNACJI, t0);
  return {
    phi: (t) => (t <= 0 ? 0 : pelzanie({ ...wspolne, fcm: beton.fcm, t0, t: t0 + t }).phi),
    epsCs: (t) => skurcz({ ...wspolne, fck: beton.fck, t: t0 + t, ts }).epsCs,
  };
}

function policz(
  model: Model, { pola: { sily }, Mrys, rysowanie }: UkladUgiecia, udzial: (id: string) => number,
  { phi, epsCs, beta, rozciaganie }: { phi: number; epsCs: number; beta: number; rozciaganie: number },
): PolaStanu {
  const { beton, beton28, stal } = model;
  const belka: Model = rozciaganie === 1 ? model : { ...model, beton: { ...beton, fctm: rozciaganie * beton.fctm } };
  const warunki = { ...warunkiStanu(model, 'quasiStala'), prawo: { rodzaj: 'liniowe', alfaE: (stal.Es * (1 + phi)) / beton28.Ecm } as const, beta, epsCs, ...(model.pelzanieNieliniowe && { phi }) };
  return polaWarunkow(belka, warunki)(sily, {
    Mrys, zakres: 'ugiecie', wymuszona: krzywiznaTemperatury(model, udzial), wymuszonaBok: krzywiznaTemperaturyWBok(model, udzial),
    ...(rysowanie && { rysowanie: rozciaganie === 1 ? rysowanie : rysowanie.map((v) => v / rozciaganie) }),
  });
}

/** Ugięcie w miejscu, w którym na końcu jest największe, w tę samą stronę. Belka, która najpierw wygina się odwrotnie, ma wartość ujemną. */
function wartosc(model: Model, p: UgieciePrzesla, strzalka: number, pola: PolaStanu): number {
  const w = ugiecieWMiejscu(model, p.odcinek, p.stacja, pola.ugiecie, strzalka, pola.bok?.ugiecie);
  return p.w < 0 ? -w : w;
}

const mm = (v: number): string => pl(v, Math.abs(v) < 10 ? 1 : 0);

function zdanie(czasy: readonly number[], czesci: readonly CzescWCzasie[]): string {
  if (czesci.length === 0) return '';
  const c = czesci.reduce((a, b) => (b.koncowe / b.granica > a.koncowe / a.granica ? b : a));
  const rok = czasy.indexOf(ROK);
  const n = czasy.length - 1;
  const poRoku = rok > 0 ? `, po roku o ${mm(c.w[rok]!)}` : '';
  const kiedy = czasy[n]! >= ROK ? `po ${pl(czasy[n]! / ROK)} latach` : `po ${pl(czasy[n]!)} dniach`;
  return `Zaraz po obciążeniu belka ugnie się o ${mm(c.w[0]!)} mm${poRoku}, a ${kiedy} o ${mm(c.w[n]!)} mm. Prawdziwa belka może się wtedy ugiąć od ${mm(c.od[n]!)} do ${mm(c.do[n]!)} mm.`;
}

function zalozenia(model: Model): string[] {
  const { srodowisko: { wiekObciazenia, wilgotnosc }, materialy } = model.projekt;
  return [
    `Całe obciążenie prawie stałe działa od ${pl(wiekObciazenia)}. dnia i już się nie zmienia, a wilgotność powietrza to stale ${pl(wilgotnosc)}%. Do tego dnia belka stoi na stemplach.`,
    `Belka widziała już pełne obciążenie, więc rysy od niego zostały. Końcowy współczynnik pełzania to ${pl(dlugotrwale(model).phi, 1)}.`,
    'Zakres bierze się z rozrzutu, który podaje sama norma: pełzania ±33%, skurczu ±49% i wytrzymałości betonu na rozciąganie ±30%. Nie obejmuje innego obciążenia, wieku ani wilgotności niż wpisane.',
    // Liczby pilnuje test: weryfikacja/laboratorium/w-czasie.ts.
    'Porównaliśmy to z 12 elementami, które jedno laboratorium obciążyło na 380 dni. Na końcu wszystkie mieściły się w zakresie, z błędem od −11 do +5%. Zaraz po obciążeniu rachunek zawyżał ugięcie, średnio o połowę.',
    ...(materialy.rodzajKruszywa === undefined ? ['Nie podano rodzaju kruszywa. Z piaskowcem ugięcie byłoby większe.'] : []),
  ];
}

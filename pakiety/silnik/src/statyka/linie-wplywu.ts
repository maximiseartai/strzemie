/**
 * Linie wpływu w pionie: ile wynosi jedna, wybrana wielkość, gdy siła 1 kN stoi w kolejnych miejscach belki.
 *
 * Metoda kinematyczna. Usuwamy więź, której siły szukamy, i przesuwamy belkę w tym miejscu o jedność. Kształt, jaki belka przyjmie, jest
 * linią wpływu (zasada Müllera-Breslaua). Między węzłami nic nie jest obciążone, więc kształt to wielomian trzeciego stopnia i mamy go
 * dokładnie, a nie w punktach. W belce statycznie wyznaczalnej części zostają proste.
 *
 * Reszta silnika liczy siły od obciążeń zupełnie inną drogą. Testy porównują obie.
 */
import { zaokraglijX, type Model } from '../model.ts';
import { podatnoscNaScinanie } from '../tarcza/czesci.ts';
import type { ObciazenieProste } from './belka.ts';
import { rozloz, rozwiaz } from './ogolny.ts';
import { podzialZginania } from './uklad.ts';

export type WielkoscWplywu =
  /** Reakcja pionowa, w górę, i moment utwierdzenia, ze znakiem jak w `Reakcja`. */
  | { rodzaj: 'R' | 'Mu'; idPodpory: string }
  /** Siły w przekroju. Dokładnie nad podporą `strona` mówi, z której jej strony leży przekrój. Brak = z prawej, a na prawym końcu z lewej. */
  | { rodzaj: 'M' | 'V'; x: number; strona?: 'lewa' | 'prawa' };

/** Rzędna w odległości `t` od początku odcinka: a₀ + a₁t + a₂t² + a₃t³. Bezwymiarowa, a dla momentów w metrach. */
export interface OdcinekLinii {
  od: number;
  do: number;
  readonly sciecie: number;
  a: readonly [number, number, number, number];
}

export type LiniaWplywu = readonly OdcinekLinii[];

interface Wezel {
  x: number;
  podpora: number | null;
  /** Sztywność podpory podzielona przez EI belki, 1/m³ i 1/m. */
  przesuw: number;
  obrot: number;
  bezMomentu: boolean;
  bezSily: boolean;
}

/** Co wymuszamy w jednym węźle. */
interface Wymuszenie {
  /** Przesunięcie i obrót podpory, m i rad. */
  osiadanie?: number;
  obrot?: number;
  /** O ile prawa część ma być niżej od lewej i o ile bardziej obrócona. */
  uskok?: number;
  zalamanie?: number;
  /** Której części trzyma się podpora, gdy w jej miejscu jest uskok. */
  podporaZ?: 'lewa' | 'prawa';
  sila?: number;
}

interface BelkaZWezlami {
  readonly wezly: readonly Wezel[];
  readonly naScinanie: number;
}

/** Momenty (przez EI) i ugięcia na obu końcach każdego odcinka. */
type Konce = readonly [Ma: number, Mb: number, wa: number, wb: number];

/**
 * null = belka nie stoi albo zgina się też w bok na innych podporach niż w pionie. W przekroju bez osi symetrii siła pionowa daje wtedy
 * momenty zależne od obu płaszczyzn naraz, a tu widać jedną.
 */
function wezlyBelki(model: Model): Wezel[] | null {
  const podzial = podzialZginania(model);
  const sprzezona = model.przestrzen?.bok && model.geometria.D !== 0 && model.projekt.belka.podpory.some((p) => p.wBok);
  if (!podzial.ok || sprzezona) return null;
  const EI = model.beton.Ecm * model.geometria.I * 1e-9;
  return podzial.wartosc.wezly.map((w) => ({
    x: model.x[w.lewa] ?? model.x[w.prawa]!, podpora: w.podpora,
    przesuw: w.sztywnosc / EI, obrot: w.sztywnoscObrotu / EI, bezMomentu: w.bezMomentu, bezSily: w.bezSily,
  }));
}

const scinanieDoEI = (model: Model): number => podatnoscNaScinanie(model) * model.beton.Ecm * model.geometria.I * 1e-9;

/** Lista z węzłem w miejscu `x` i jego numer. */
function zWezlem(wezly: readonly Wezel[], x: number): [Wezel[], number] {
  const i = wezly.findIndex((w) => w.x >= x);
  if (wezly[i]!.x === x) return [[...wezly], i];
  return [wezly.toSpliced(i, 0, { x, podpora: null, przesuw: 0, obrot: 0, bezMomentu: false, bezSily: false }), i];
}

type Wyraz = readonly [niewiadoma: number, wspolczynnik: number];

/** Belka o EI = 1 z wymuszeniem w węźle `gdzie`. W każdym węźle są cztery równania, a na końcach belki po dwa. */
function rozwiazBelke({ wezly, naScinanie }: BelkaZWezlami, gdzie: number, z: Wymuszenie): Konce[] {
  const m = wezly.length - 1;
  const n = 4 * m;
  const A = new Float64Array(n * n);
  const b = new Float64Array(n);
  let r = 0;
  const rownanie = (wyrazy: readonly Wyraz[], prawa = 0) => {
    for (const [k, c] of wyrazy) A[r * n + k]! += c;
    b[r++] = prawa;
  };
  const dl = (k: number) => wezly[k + 1]!.x - wezly[k]!.x;
  const razy = (wyrazy: readonly Wyraz[], c: number) => wyrazy.map(([k, v]) => [k, v * c] as const);
  const V = (k: number): Wyraz[] => [[4 * k + 1, 1 / dl(k)], [4 * k, -1 / dl(k)]];
  const cieciwa = (k: number): Wyraz[] => [[4 * k + 3, 1 / dl(k)], [4 * k + 2, -1 / dl(k)]];
  /** Obrót na lewym końcu odcinka (po prawej stronie węzła) i na prawym. */
  const obrotP = (k: number): Wyraz[] => [...cieciwa(k), [4 * k, dl(k) / 3], [4 * k + 1, dl(k) / 6], ...razy(V(k), -naScinanie)];
  const obrotL = (k: number): Wyraz[] => [...cieciwa(k), [4 * k, -dl(k) / 6], [4 * k + 1, -dl(k) / 3], ...razy(V(k), -naScinanie)];

  wezly.forEach((w, i) => {
    const { osiadanie = 0, obrot = 0, uskok = 0, zalamanie = 0, podporaZ, sila = 0 } = i === gdzie ? z : {};
    const [l, p] = [i === 0 ? null : i - 1, i === m ? null : i];
    const zPrawej = p !== null && (podporaZ !== 'lewa' || l === null);
    const ugiecie: Wyraz = zPrawej ? [4 * p + 2, 1] : [4 * l! + 3, 1];
    const skok = (lewa: readonly Wyraz[], prawa: readonly Wyraz[]) => [...razy(lewa, -1), ...prawa];
    if (w.bezSily) {
      // Siła przyłożona w samym połączeniu działa na część po jego prawej, tak jak w `ogolny.ts`.
      rownanie(V(l!));
      rownanie(V(p!), -sila);
    } else {
      if (l !== null && p !== null) rownanie([[4 * p + 2, 1], [4 * l + 3, -1]], uskok);
      if (w.przesuw === Infinity) rownanie([ugiecie], osiadanie);
      else rownanie([...skok(l === null ? [] : V(l), p === null ? [] : V(p)), ...razy([ugiecie], -w.przesuw)], -sila - w.przesuw * osiadanie);
    }
    if (w.bezMomentu) {
      rownanie([[4 * l! + 1, 1]]);
      rownanie([[4 * p!, 1]]);
    } else {
      if (l !== null && p !== null) rownanie(skok(obrotL(l), obrotP(p)), zalamanie);
      const obrotPodpory = zPrawej ? obrotP(p) : obrotL(l!);
      if (w.obrot === Infinity) rownanie(obrotPodpory, obrot);
      else rownanie([...skok(l === null ? [] : [[4 * l + 1, 1]], p === null ? [] : [[4 * p, 1]]), ...razy(obrotPodpory, w.obrot)], w.obrot * obrot);
    }
  });
  const X = rozwiaz(rozloz(A, n), b);
  return Array.from({ length: m }, (_, k) => [X[4 * k]!, X[4 * k + 1]!, X[4 * k + 2]!, X[4 * k + 3]!]);
}

/** Linia wpływu jednej wielkości. null = nie da się jej policzyć w samym pionie albo nie ma takiej podpory. */
export function liniaWplywu(model: Model, w: WielkoscWplywu): LiniaWplywu | null {
  const wezlyModelu = wezlyBelki(model);
  if (!wezlyModelu) return null;
  const naScinanie = scinanieDoEI(model);
  const linia = (wezly: readonly Wezel[], gdzie: number, z: Wymuszenie): LiniaWplywu => ksztalt({ wezly, naScinanie }, rozwiazBelke({ wezly, naScinanie }, gdzie, z));

  if ('idPodpory' in w) {
    const gdzie = wezlyModelu.findIndex((q) => q.podpora !== null && model.projekt.belka.podpory[q.podpora]!.id === w.idPodpory);
    if (gdzie < 0) return null;
    return linia(wezlyModelu, gdzie, w.rodzaj === 'R' ? { osiadanie: 1 } : { obrot: -1 });
  }
  const [wezly, i] = zWezlem(wezlyModelu, zaokraglijX(w.x));
  const [poczatek, koniec] = [i === 0, i === wezly.length - 1];
  const M = w.rodzaj === 'M';
  // Na końcu belki po drugiej stronie przekroju zostaje sama podpora, więc zamiast części belki rusza się ona.
  if (poczatek || koniec) {
    const znak = poczatek === M ? -1 : 1;
    return linia(wezly, i, M ? { obrot: znak } : { osiadanie: znak });
  }
  const podporaZ = w.strona === 'lewa' ? 'prawa' : 'lewa';
  return linia(wezly, i, M ? { zalamanie: -1, podporaZ } : { uskok: 1, podporaZ });
}

/** Współczynniki, które na długości odcinka zmieniają rzędną o mniej, są zaokrągleniem. */
const ZERO = 1e-12;

function ksztalt({ wezly, naScinanie }: BelkaZWezlami, konce: readonly Konce[]): LiniaWplywu {
  const skala = konce.reduce((s, [, , wa, wb]) => Math.max(s, Math.abs(wa), Math.abs(wb)), 0) || 1;
  return konce.map(([Ma, Mb, wa, wb], k): OdcinekLinii => {
    const [od, dokad] = [wezly[k]!.x, wezly[k + 1]!.x];
    const L = dokad - od;
    const a = [wa, (wb - wa) / L + (L * (2 * Ma + Mb)) / 6, -Ma / 2, (Ma - Mb) / (6 * L)] as const;
    const czysty = (v: number, n: number) => (Math.abs(v) * L ** n < ZERO * skala ? 0 : v);
    return { od, do: dokad, sciecie: czysty((naScinanie * (Mb - Ma)) / L, 1), a: [czysty(a[0], 0), czysty(a[1], 1), czysty(a[2], 2), czysty(a[3], 3)] };
  });
}

const wartosc = ({ od, a }: OdcinekLinii, x: number): number => {
  const t = x - od;
  return a[0] + t * (a[1] + t * (a[2] + t * a[3]));
};
const nachylenie = ({ od, a }: OdcinekLinii, x: number): number => {
  const t = x - od;
  return a[1] + t * (2 * a[2] + 3 * t * a[3]);
};

const obrot = (o: OdcinekLinii, x: number): number => nachylenie(o, x) - o.sciecie;

/** Odcinki, które stykają się w `x`. W środku odcinka to dwa razy ten sam. */
function przy(linia: LiniaWplywu, x: number): [OdcinekLinii, OdcinekLinii] {
  const prawy = linia.find((o) => x < o.do) ?? linia.at(-1)!;
  const lewy = linia.find((o) => x <= o.do) ?? prawy;
  return [lewy, prawy];
}

/** Rzędna tuż z lewej i tuż z prawej. Różnią się tylko w przekroju, którego siły poprzecznej dotyczy linia, i w łyżwie. */
export function rzedna(linia: LiniaWplywu, x: number): { lewa: number; prawa: number } {
  const [l, p] = przy(linia, x);
  return { lewa: wartosc(l, x), prawa: wartosc(p, x) };
}

/** Miejsca zerowe funkcji a + bt + ct² w środku przedziału (0, L). */
function zeraKwadratowej(a: number, b: number, c: number, L: number): number[] {
  if (c === 0) return b === 0 ? [] : [-a / b].filter((t) => t > 0 && t < L);
  const d = b * b - 4 * a * c;
  if (d < 0) return [];
  // Druga postać wzoru nie odejmuje prawie równych liczb.
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(d)) / 2;
  return [q / c, ...(q === 0 ? [] : [a / q])].filter((t) => t > 0 && t < L);
}

/** Miejsca zerowe w środku odcinka. Między sąsiednimi szczytami funkcja jest monotoniczna, więc wystarczy połowienie. */
function zera(o: OdcinekLinii): number[] {
  const kresy = [o.od, ...szczyty(o), o.do];
  return kresy.slice(1).flatMap((dokad, i) => {
    let [a, b] = [kresy[i]!, dokad];
    const [fa, fb] = [wartosc(o, a), wartosc(o, b)];
    if (fa * fb >= 0) return [];
    for (let k = 0; k < 60; k++) {
      const c = (a + b) / 2;
      if (wartosc(o, c) * fa > 0) a = c;
      else b = c;
    }
    return [(a + b) / 2];
  });
}

const szczyty = (o: OdcinekLinii): number[] => zeraKwadratowej(o.a[1], 2 * o.a[2], 3 * o.a[3], o.do - o.od).map((t) => o.od + t).sort((a, b) => a - b);

/** Całka z rzędnej razy obciążenie `q0 + q1·(x - od)` od `od` do `dokad`, w obrębie jednego odcinka. */
function calka(o: OdcinekLinii, od: number, dokad: number, q0 = 1, q1 = 0): number {
  // Kwadratura Gaussa z trzema węzłami jest dokładna do piątego stopnia, a tu jest najwyżej czwarty.
  const [s, h] = [(od + dokad) / 2, (dokad - od) / 2];
  const f = (x: number) => wartosc(o, x) * (q0 + q1 * (x - od));
  const d = h * Math.sqrt(0.6);
  return (h * (5 * f(s - d) + 8 * f(s) + 5 * f(s + d))) / 9;
}

export interface Ustawienie {
  /** Gdzie postawić jedną siłę i ile da 1 kN. `strona` mówi, z której strony przekroju, gdy linia tam skacze. */
  sila: { x: number; rzedna: number; strona: 'lewa' | 'prawa' | null };
  /** Na jakich odcinkach położyć obciążenie rozłożone i ile da 1 kN/m. */
  odcinki: { od: number; do: number }[];
  pole: number;
}

/** Mniejsza rzędna to zaokrąglenie. */
const PROG = 1e-9;

/** Ustawienie, które daje największy wynik danego znaku. null = obciążenie w dół nigdzie takiego nie daje. */
export function najgorszeUstawienie(linia: LiniaWplywu, znak: 1 | -1): Ustawienie | null {
  let sila: Ustawienie['sila'] | null = null;
  const odcinki: { od: number; do: number }[] = [];
  let pole = 0;

  for (const [k, o] of linia.entries()) {
    for (const x of [o.od, ...szczyty(o), o.do]) {
      const v = wartosc(o, x);
      if (v * znak <= (sila ? sila.rzedna * znak * (1 + PROG) : PROG)) continue;
      const obok = x === o.od ? linia[k - 1] : x === o.do ? linia[k + 1] : undefined;
      const skacze = obok !== undefined && Math.abs(wartosc(obok, x) - v) > PROG;
      sila = { x, rzedna: v, strona: skacze ? (x === o.od ? 'prawa' : 'lewa') : null };
    }
    const kresy = [o.od, ...zera(o), o.do];
    kresy.slice(1).forEach((dokad, i) => {
      const od = kresy[i]!;
      if (wartosc(o, (od + dokad) / 2) * znak <= PROG) return;
      pole += calka(o, od, dokad);
      const ostatni = odcinki.at(-1);
      if (ostatni && ostatni.do === od) ostatni.do = dokad;
      else odcinki.push({ od, do: dokad });
    });
  }
  return sila && { sila, odcinki, pole };
}

/** Wynik od podanych obciążeń: siły razy rzędne, obciążenia rozłożone razy pola, momenty razy nachylenie. */
export function wynikZLinii(linia: LiniaWplywu, obciazenia: readonly ObciazenieProste[]): number {
  let suma = 0;
  for (const o of obciazenia) {
    if (o.kierunek !== 'pion') continue;
    switch (o.typ) {
      case 'sila': suma += o.wartosc * rzedna(linia, o.x).prawa; break;
      case 'moment': suma += o.wartosc * obrot(przy(linia, o.x)[1], o.x); break;
      case 'liniowe':
      case 'momentRozlozony': {
        const k = (o.q2 - o.q1) / (o.x2 - o.x1);
        for (const c of linia) {
          const [od, dokad] = [Math.max(o.x1, c.od), Math.min(o.x2, c.do)];
          if (od >= dokad) continue;
          const q0 = o.q1 + k * (od - o.x1);
          if (o.typ === 'liniowe') suma += calka(c, od, dokad, q0, k);
          else suma += calka({ od: c.od, do: c.do, sciecie: 0, a: [c.a[1] - c.sciecie, 2 * c.a[2], 3 * c.a[3], 0] }, od, dokad, q0, k);
        }
        break;
      }
      default: o satisfies never;
    }
  }
  return suma;
}

/** Wykresy sił w belce pod jedną siłą 1 kN: punkty, między którymi linie są proste. */
export interface PodSila {
  M: [x: number, wartosc: number][];
  V: [x: number, wartosc: number][];
}

/** null z tych samych powodów co w `liniaWplywu`. */
export function podSilaJednostkowa(model: Model, x: number): PodSila | null {
  const belka = wezlyBelki(model);
  if (!belka) return null;
  const [wezly, i] = zWezlem(belka, zaokraglijX(x));
  const konce = rozwiazBelke({ wezly, naScinanie: scinanieDoEI(model) }, i, { sila: 1 });
  return {
    M: konce.flatMap(([Ma, Mb], k): PodSila['M'] => [[wezly[k]!.x, Ma], [wezly[k + 1]!.x, Mb]]),
    V: konce.flatMap(([Ma, Mb], k): PodSila['V'] => {
      const V = (Mb - Ma) / (wezly[k + 1]!.x - wezly[k]!.x);
      return [[wezly[k]!.x, V], [wezly[k + 1]!.x, V]];
    }),
  };
}

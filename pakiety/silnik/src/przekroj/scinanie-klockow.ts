/**
 * Środek ścinania i moment bezwładności na skręcanie przekroju z klocków, sprężyście.
 *
 * Funkcja spaczenia ω spełnia w przekroju równanie Laplace'a, a na brzegu, także na brzegu otworu, znana jest jej pochodna: ∂ω/∂n = y·n_x - x·n_y.
 * Wystarczy więc sam brzeg (metoda elementów brzegowych): nie ma siatki, a całki po prostym odcinku są ścisłe, także w cienkiej ściance.
 * Środek ścinania to punkt, względem którego spaczenie nie ma części liniowej (Trefftz), tak jak w `srodek-scinania.ts`.
 */
import { calkiKrawedzi, naLuku, suma, ZERO, type Krawedz, type XY } from './kontur.ts';
import type { PrzekrojKlockow } from './naprezenia-klockow.ts';
import { brzegObszaru } from './pasma-klockow.ts';

export interface SkrecanieKlockow {
  /** Środek ścinania w układzie klocków, mm. */
  srodek: XY;
  /** Moment bezwładności na skręcanie, mm⁴. */
  J: number;
  /**
   * Naprężenie styczne od momentu 1 Nmm, 1/mm³, w prawo i w górę. Moment dodatni kręci na rysunku przeciwnie do zegara.
   * W narożu wypukłym jest zerem, a w ostrym narożu wklęsłym teoria daje nieskończoność, więc tam liczba zależy od podziału brzegu.
   */
  tau(q: XY): XY;
  /** Punkty na brzegu, w których szuka się największego naprężenia, bez okolic ostrych naroży wklęsłych. */
  brzeg: readonly XY[];
}

/** Tyle odcinków dostaje mniej więcej cały brzeg i najmniej tyle jedna krawędź. */
const NA_BRZEGU = 420;
const NA_KRAWEDZI = 6;
/** Łuk zastępują cięciwy nie dłuższe niż ten kąt. */
const CIECIWA = Math.PI / 18;

/** Odcinek brzegu z numerami węzłów na końcach. ω zmienia się na nim liniowo. */
interface Odcinek {
  a: XY;
  dl: number;
  tx: number;
  ty: number;
  od: number;
  do: number;
}

/** Przy narożach podział jest gęstszy, bo tam ω zmienia się najszybciej. */
function podzielBrzeg(brzeg: readonly Krawedz[], srodek: XY): { odcinki: Odcinek[]; wezly: XY[] } {
  const dlugosc = (k: Krawedz) => (k.luk ? Math.abs(k.luk.kat) * k.luk.r : Math.hypot(k.b.x - k.a.x, k.b.y - k.a.y));
  const obwod = brzeg.reduce((s, k) => s + dlugosc(k), 0);
  const wezly: XY[] = [];
  const konce: number[] = [];
  const wezel = ({ x, y }: XY): number => {
    // Wspólny węzeł mają tylko końce krawędzi. W punkcie, w którym stykają się cztery, wartości i tak są dwie, ale różnią się za mało, żeby to rozdzielać.
    const stary = konce.find((nr) => Math.abs(wezly[nr]!.x - x) + Math.abs(wezly[nr]!.y - y) < 1e-4);
    if (stary !== undefined) return stary;
    konce.push(wezly.length);
    return wezly.push({ x, y }) - 1;
  };
  const odcinki = brzeg.flatMap((k): Odcinek[] => {
    const naObwodzie = Math.ceil((dlugosc(k) / obwod) * NA_BRZEGU);
    const n = k.luk ? Math.max(2, Math.ceil(Math.abs(k.luk.kat) / CIECIWA), naObwodzie) : Math.max(NA_KRAWEDZI, naObwodzie);
    const udzial = (i: number) => (k.luk ? i / n : 0.5 * (i / n) + (1 - Math.cos((Math.PI * i) / n)) / 4);
    const przesun = (q: XY): XY => ({ x: q.x - srodek.x, y: q.y - srodek.y });
    const punkt = (t: number): XY => przesun(k.luk ? naLuku(k.luk, t) : { x: k.a.x + (k.b.x - k.a.x) * t, y: k.a.y + (k.b.y - k.a.y) * t });
    const numery = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? wezel(przesun(k.a)) : i === n ? wezel(przesun(k.b)) : wezly.push(punkt(udzial(i))) - 1));
    return numery.slice(1).map((nr, i) => {
      const [a, b] = [wezly[numery[i]!]!, wezly[nr]!];
      const dl = Math.hypot(b.x - a.x, b.y - a.y);
      return { a, dl, tx: (b.x - a.x) / dl, ty: (b.y - a.y) / dl, od: numery[i]!, do: nr };
    });
  });
  return { odcinki, wezly };
}

/** Eliminacja Gaussa z wyborem wiersza, w miejscu. */
function rozwiaz(A: Float64Array, b: Float64Array): Float64Array {
  const n = b.length;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]!) > Math.abs(A[p * n + k]!)) p = i;
    if (p !== k) {
      for (let j = k; j < n; j++) [A[k * n + j], A[p * n + j]] = [A[p * n + j]!, A[k * n + j]!];
      [b[k], b[p]] = [b[p]!, b[k]!];
    }
    for (let i = k + 1; i < n; i++) {
      const f = A[i * n + k]! / A[k * n + k]!;
      if (f === 0) continue;
      for (let j = k + 1; j < n; j++) A[i * n + j]! -= f * A[k * n + j]!;
      b[i]! -= f * b[k]!;
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]!;
    for (let j = i + 1; j < n; j++) s -= A[i * n + j]! * b[j]!;
    b[i] = s / A[i * n + i]!;
  }
  return b;
}

/**
 * Równanie brzegowe w punkcie (x, y): współczynniki przy ω w węzłach dopisuje do `wiersz`, a oddaje prawą stronę ze znanej pochodnej na brzegu.
 * Całki po odcinkach są ścisłe.
 */
function calkiBrzegu(odcinki: readonly Odcinek[], { x, y }: XY, wiersz: Float64Array): number {
  let prawa = 0;
  for (const { a, dl, tx, ty, od, do: dokad } of odcinki) {
    // Współrzędna wzdłuż odcinka i odległość od jego prostej. Normalna na zewnątrz to styczna obrócona w prawo.
    const [rx, ry] = [a.x - x, a.y - y];
    const [s1, d] = [rx * tx + ry * ty, rx * ty - ry * tx];
    const s2 = s1 + dl;
    const [r1, r2] = [s1 * s1 + d * d, s2 * s2 + d * d];
    const [ln1, ln2] = [r1 > 1e-18 ? Math.log(r1) / 2 : 0, r2 > 1e-18 ? Math.log(r2) / 2 : 0];
    const kat = Math.abs(d) < 1e-10 ? 0 : Math.atan(s2 / d) - Math.atan(s1 / d);
    const K1 = d * (ln2 - ln1);
    wiersz[od]! += (s2 * kat - K1) / dl;
    wiersz[dokad]! += (K1 - s1 * kat) / dl;
    // Pochodna na brzegu, y·n_x - x·n_y ze znakiem minus, to rzut położenia na styczną, więc rośnie liniowo o długość odcinka.
    const calkaLn = s2 * ln2 - s1 * ln1 - dl + d * kat;
    const calkaSLn = (r2 * ln2 - r1 * ln1) / 2 - (s2 * s2 - s1 * s1) / 4;
    prawa += (a.x * tx + a.y * ty - s1) * calkaLn + calkaSLn;
  }
  return prawa;
}

/** Bliżej brzegu niż tyle długości odcinka całki są niedokładne, więc wartość bierze się między samym brzegiem a tą głębokością. W cieńszej ściance ta głębokość leży przy drugim brzegu albo za nim, więc wartość bierze się między oboma brzegami. */
const PRZY_BRZEGU = 1.5;

const miedzy = (a: XY, b: XY, udzial: number): XY => ({ x: a.x * (1 - udzial) + b.x * udzial, y: a.y * (1 - udzial) + b.y * udzial });

interface PunktBrzegu {
  i: number;
  t: number;
  d: number;
}

function punktBrzegu({ a, tx, ty, dl }: Odcinek, i: number, q: XY): PunktBrzegu {
  const t = Math.min(Math.max((q.x - a.x) * tx + (q.y - a.y) * ty, 0), dl);

  return { i, t, d: Math.hypot(q.x - a.x - t * tx, q.y - a.y - t * ty) };
}

const COS_STOZKA_NAPRZECIW = 0.5;

function brzegNaprzeciw(odcinki: readonly Odcinek[], q: XY, wGlab: XY): PunktBrzegu | null {
  let naj: PunktBrzegu | null = null;

  for (const [i, o] of odcinki.entries()) {
    const k = punktBrzegu(o, i, q);
    const wzdluz = (o.a.x + k.t * o.tx - q.x) * wGlab.x + (o.a.y + k.t * o.ty - q.y) * wGlab.y;

    if (wzdluz > COS_STOZKA_NAPRZECIW * k.d && k.d < (naj?.d ?? Infinity)) naj = k;
  }

  return naj;
}

/** Pole naprężeń od skręcania: τ = (∂ω/∂x - y, ∂ω/∂y + x) / J. @param zasieg tak blisko ostrego naroża wklęsłego liczba zależy od podziału, mm */
function poleSkrecania(odcinki: readonly Odcinek[], wezly: readonly XY[], w: Float64Array, J: number, srodek: XY, zasieg: number): Pick<SkrecanieKlockow, 'tau' | 'brzeg'> {
  // Na brzegu naprężenie idzie wzdłuż niego, więc wystarcza różnica ω na końcach odcinka.
  const wzdluz = odcinki.map((o) => ((w[o.do]! - w[o.od]!) / o.dl + o.a.x * o.ty - o.a.y * o.tx) / J);
  const omega = (q: XY): number => {
    const wiersz = new Float64Array(wezly.length);
    const prawa = calkiBrzegu(odcinki, q, wiersz);
    return (wiersz.reduce((s, v, i) => s + v * w[i]!, 0) - prawa) / (2 * Math.PI);
  };
  const naBrzegu = (i: number, t: number): XY => {
    const o = odcinki[i]!;
    // Różnica ω opisuje środek odcinka. Ku końcowi wartość dochodzi do sąsiada, a w narożu wypukłym do zera.
    const [koniec, doKonca] = t < o.dl / 2 ? [o.od, t] : [o.do, o.dl - t];
    const wlasna = wzdluz[i]!;
    const sasiad = odcinki.findIndex((r, k) => k !== i && (r.od === koniec || r.do === koniec));
    const r = odcinki[sasiad];
    let naKoncu = wlasna;
    if (r) {
      // Obszar leży po lewej stronie obiegu, więc skręt w lewo to naroże wypukłe.
      const skret = (o.tx * r.ty - o.ty * r.tx) * (o.do === koniec ? 1 : -1);
      naKoncu = skret > NAROZE ? 0 : skret < -NAROZE ? wlasna : (wlasna * r.dl + wzdluz[sasiad]! * o.dl) / (o.dl + r.dl);
    }
    const v = naKoncu + ((wlasna - naKoncu) * 2 * doKonca) / o.dl;
    return { x: v * o.tx || 0, y: v * o.ty || 0 };
  };
  const wSrodku = (q: XY, h: number): XY => ({
    x: ((omega({ x: q.x + h, y: q.y }) - omega({ x: q.x - h, y: q.y })) / (2 * h) - q.y) / J, y: ((omega({ x: q.x, y: q.y + h }) - omega({ x: q.x, y: q.y - h })) / (2 * h) + q.x) / J,
  });
  const tau = (punkt: XY): XY => {
    const q = { x: punkt.x - srodek.x, y: punkt.y - srodek.y };
    const naj = odcinki.reduce((najblizszy: PunktBrzegu, odcinek, i) => {
      const k = punktBrzegu(odcinek, i, q);

      return k.d < najblizszy.d - 1e-9 ? k : najblizszy;
    }, { i: 0, t: 0, d: Infinity });

    const o = odcinki[naj.i]!;
    const pas = PRZY_BRZEGU * o.dl;
    if (naj.d < 1e-6) return naBrzegu(naj.i, naj.t);

    const [bx, by] = [o.a.x + naj.t * o.tx, o.a.y + naj.t * o.ty];
    const naprzeciw = brzegNaprzeciw(odcinki, q, { x: (q.x - bx) / naj.d, y: (q.y - by) / naj.d });

    if (naprzeciw && naj.d + naprzeciw.d < 2 * Math.max(pas, PRZY_BRZEGU * odcinki[naprzeciw.i]!.dl)) {
      return miedzy(naBrzegu(naj.i, naj.t), naBrzegu(naprzeciw.i, naprzeciw.t), naj.d / (naj.d + naprzeciw.d));
    }

    if (naj.d >= pas) return wSrodku(q, Math.min(0.2 * naj.d, 0.5));

    const glebiej = wSrodku({ x: bx + ((q.x - bx) * pas) / naj.d, y: by + ((q.y - by) * pas) / naj.d }, Math.min(0.2 * pas, 0.5));

    return miedzy(naBrzegu(naj.i, naj.t), glebiej, naj.d / pas);
  };
  const wklesle = odcinki.flatMap((o) => { const r = odcinki.find((q) => q.od === o.do); return r && o.tx * r.ty - o.ty * r.tx < -NAROZE ? [wezly[o.do]!] : []; });
  const brzeg = odcinki.map((o) => ({ x: o.a.x + (o.tx * o.dl) / 2, y: o.a.y + (o.ty * o.dl) / 2 })).filter((q) => wklesle.every((n) => Math.hypot(n.x - q.x, n.y - q.y) > zasieg)).map((q): XY => ({ x: q.x + srodek.x, y: q.y + srodek.y }));
  return { tau, brzeg };
}
/** Sinus kąta, od którego załamanie brzegu jest narożem, a nie cięciwą łuku. */
const NAROZE = Math.sin((2 * CIECIWA) + 1e-9);

const GAUSS = [[0.5 - Math.sqrt(0.15), 5 / 18], [0.5, 8 / 18], [0.5 + Math.sqrt(0.15), 5 / 18]] as const;

const zapamietane = new WeakMap<PrzekrojKlockow, SkrecanieKlockow | null>();

/** Układ kilkuset równań liczy się kilkadziesiąt milisekund, więc wynik zostaje przy przekroju. */
export function skrecanieKlockow(p: PrzekrojKlockow): SkrecanieKlockow | null {
  const jest = zapamietane.get(p);

  if (jest !== undefined) return jest;
  const nowe = policz(p);
  zapamietane.set(p, nowe);

  return nowe;
}

/** null = przekrój jest w kilku kawałkach albo klocki na siebie zachodzą, więc nie wiadomo, jak się skręca. */
function policz(p: PrzekrojKlockow): SkrecanieKlockow | null {
  const { obszar } = p;
  if (obszar.czesci !== 1 || obszar.zachodza.length > 0 || obszar.wPustym.length > 0) return null;
  const { odcinki, wezly } = podzielBrzeg(brzegObszaru(obszar), p);
  const n = wezly.length;
  const A = new Float64Array(n * n);
  const prawa = new Float64Array(n);
  const skala = p.Ix ** 0.25;
  wezly.forEach((q, i) => {
    const wiersz = A.subarray(i * n, (i + 1) * n);
    prawa[i] = calkiBrzegu(odcinki, q, wiersz);
    // Stałe ω spełnia równanie bez prawej strony, więc suma wiersza jest zerem. To daje wyraz na przekątnej bez liczenia kąta naroża.
    let suma = 0;
    for (let j = 0; j < n; j++) if (j !== i) suma += wiersz[j]!;
    wiersz[i] = -suma;
  });
  // Zadanie nie wyznacza stałej, więc żądamy, żeby średnie ω było zerem.
  for (let i = 0; i < n; i++) for (const o of odcinki) {
    A[i * n + o.od]! += o.dl / skala / 2;
    A[i * n + o.do]! += o.dl / skala / 2;
  }
  const w = rozwiaz(A, prawa);
  let [Iwx, Iwy, wq] = [0, 0, 0];
  for (const { a, dl, tx, ty, od, do: dokad } of odcinki) for (const [t, waga] of GAUSS) {
    const [x, y, omega] = [a.x + tx * dl * t, a.y + ty * dl * t, w[od]! * (1 - t) + w[dokad]! * t];
    const q = y * ty + x * tx;
    // ∫ω·x dA i ∫ω·y dA z drugiej tożsamości Greena.
    Iwx += waga * dl * ((omega * x * x * ty) / 2 - (x ** 3 / 6) * q);
    Iwy += waga * dl * ((-omega * y * y * tx) / 2 - (y ** 3 / 6) * q);
    wq += waga * dl * omega * q;
  }
  // Momenty z tych samych cięciw co ω. W cienkiej ściance J to mała różnica dwóch dużych liczb, więc dokładny łuk by ją zepsuł.
  const c = odcinki.reduce((s, o) => suma(s, calkiKrawedzi({ a: o.a, b: { x: o.a.x + o.tx * o.dl, y: o.a.y + o.ty * o.dl } })), ZERO);
  const D = c.Ixx * c.Iyy - c.Ixy * c.Ixy;
  const J = c.Ixx + c.Iyy - wq;
  return { J, ...poleSkrecania(odcinki, wezly, w, J, p, 0.15 * Math.sqrt(p.A)), srodek: { x: p.x + (Iwx * c.Ixy - c.Ixx * Iwy) / D, y: p.y + (c.Iyy * Iwx - c.Ixy * Iwy) / D } };
}

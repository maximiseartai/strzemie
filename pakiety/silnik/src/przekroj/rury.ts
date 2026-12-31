/**
 * Rury zastępcze do skręcania, 6.3.1(3) do 6.3.2(1). Lity beton zamieniamy na rurę o cienkiej ściance, a skrzynka jest nią z natury.
 *
 * Przekrój otwarty wolno podzielić na prostokąty, z których każdy skręca się osobno. Norma nie mówi, jak dzielić,
 * więc podajemy kilka podziałów. Wybiera z nich `sgn/skrecanie.ts`, bo wybór zależy od strzemion.
 */
import { element, paryWKolo, wTrojke, type Niepusta } from '../krotki.ts';
import type { Odcinek, Punkt, Strona } from './geometria.ts';

export interface SciankaRury {
  /** Końce linii środkowej. Kolejne ścianki tworzą obwód przeciwnie do ruchu wskazówek, gdy z rośnie w prawo. */
  od: Punkt;
  do: Punkt;
  /** Grubość, mm. */
  t: number;
}

export interface Rura {
  /** Która część przekroju. `calosc` to przekrój bez półek albo skrzynka. */
  czesc: 'calosc' | 'srodnik' | Strona;
  /** Lity beton. Tylko dla niego obowiązuje (6.31). */
  lita: boolean;
  /** Obrys zewnętrzny tej części, mm. W trapezie `b` to średnia szerokość. */
  b: number;
  h: number;
  /** Pole i obwód obrysu zewnętrznego, w skrzynce razem z otworem. */
  A: number;
  u: number;
  scianki: SciankaRury[];
  /** Grubość najcieńszej ścianki. */
  tef: number;
  /** Pole wewnątrz linii środkowej. 0 = część jest za wąska na rurę. */
  Ak: number;
  uk: number;
  /** Sztywność na skręcanie przed zarysowaniem, mm⁴. Służy do podziału momentu między części. */
  J: number;
}

/** Rury, które pracują razem. Moment dzieli się między nie w stosunku sztywności przed zarysowaniem, 6.3.1(4). */
export interface PodzialNaRury {
  rury: readonly Rura[];
  /** Część momentu, która przypada na każdą rurę, od 0 do 1. */
  udzialy: readonly number[];
  /** Najcieńsza ścianka. */
  tef: number;
  /** Suma pól wewnątrz linii środkowych. 0 = przekrój za wąski na rurę. */
  Ak: number;
  /** Obwód linii środkowej. Przy kilku rurach obwód zastępczy, taki że T·u_k/(4·A_k) to siła w bardziej obciążonym pasie. */
  uk: number;
  /** Opór krzyżulców całości, mm³: T_Rd,max = ν·f_cd·oporBetonu·cot θ/(1 + cot²θ). Dla jednej rury 2·A_k·t_ef. */
  oporBetonu: number;
  /** Lity beton. Tylko dla niego (6.31) pozwala poprzestać na zbrojeniu minimalnym, 6.3.2(5). */
  lity: boolean;
}

function razem(rury: Niepusta<Rura>): PodzialNaRury {
  const [r, ...inne] = rury;

  if (inne.length === 0) {
    return { rury, udzialy: [1], tef: r.tef, Ak: r.Ak, uk: r.uk, oporBetonu: 2 * r.Ak * r.tef, lity: r.lita };
  }
  const sumaJ = rury.reduce((s, q) => s + q.J, 0);
  const zUdzialem = rury.map((q) => ({ q, udzial: q.J / sumaJ }));
  const Ak = rury.reduce((s, q) => s + q.Ak, 0);

  // Siłę podłużną półki przejmują pręty tej półki, a siłę środnika po połowie oba pasy.
  const wPasie = (pas: Strona) => zUdzialem.reduce((s, { q, udzial }) =>
    s + (q.czesc === 'srodnik' ? 0.5 : q.czesc === pas ? 1 : 0) * ((udzial * q.uk) / (2 * q.Ak)), 0);

  return {
    rury, udzialy: zUdzialem.map(({ udzial }) => udzial), Ak,
    tef: Math.min(...rury.map((q) => q.tef)),
    uk: 4 * Ak * Math.max(wPasie('dol'), wPasie('gora')),
    oporBetonu: Math.min(...zUdzialem.map(({ q, udzial }) => (2 * q.Ak * q.tef) / udzial)),
    lity: rury.every((q) => q.lita),
  };
}

type Czesc = Rura['czesc'];

/** Stała skręcania prostokąta z szeregu Saint-Venanta. Pięć wyrazów daje błąd poniżej 0,001%. */
export function sztywnoscProstokata(b: number, h: number): number {
  const [krotszy, dluzszy] = b < h ? [b, h] : [h, b];
  let suma = 0;
  for (let n = 1; n <= 9; n += 2) suma += Math.tanh((n * Math.PI * dluzszy) / (2 * krotszy)) / n ** 5;
  return dluzszy * krotszy ** 3 * (1 / 3 - ((64 * krotszy) / (Math.PI ** 5 * dluzszy)) * suma);
}

/** @param t grubości ścianek: dolnej, prawej, górnej i lewej */
function obwodZNarozy(naroza: readonly [Punkt, Punkt, Punkt, Punkt], t: readonly [number, number, number, number]): SciankaRury[] {
  return paryWKolo(naroza).map(([od, dokad], i) => ({ od, do: dokad, t: element(t, i) }));
}

/** Prostokąt lity w obrysie `z` × [y0, y1]. */
function prostokatna(czesc: Czesc, z: Odcinek, y0: number, y1: number, cOsi: number): Rura {
  const [b, h] = [z.do - z.od, y1 - y0];
  const [A, u] = [b * h, 2 * (b + h)];
  const tef = Math.max(A / u, 2 * cOsi);
  const wspolne = { czesc, lita: true, b, h, A, u, tef };
  if (tef >= Math.min(b, h)) return { ...wspolne, scianki: [], Ak: 0, uk: 0, J: 0 };
  const [dol, gora, lewo, prawo] = [y0 + tef / 2, y1 - tef / 2, z.od + tef / 2, z.do - tef / 2];
  return {
    ...wspolne,
    scianki: obwodZNarozy([{ y: dol, z: lewo }, { y: dol, z: prawo }, { y: gora, z: prawo }, { y: gora, z: lewo }], [tef, tef, tef, tef]),
    Ak: (b - tef) * (h - tef),
    uk: 2 * (b + h - 2 * tef),
    J: sztywnoscProstokata(b, h),
  };
}

const wokolOsi = (b: number): Odcinek => ({ od: -b / 2, do: b / 2 });

export const rurySrodnika = (b: number, h: number, cOsi: number): PodzialNaRury[] => [razem([prostokatna('calosc', wokolOsi(b), 0, h, cOsi)])];

export function ruryTrapezu(bDol: number, bGora: number, h: number, cOsi: number): PodzialNaRury[] {
  const m = (bGora - bDol) / 2 / h;
  const bok = h * Math.sqrt(1 + m * m);
  const [b, A, u] = [(bDol + bGora) / 2, ((bDol + bGora) / 2) * h, bDol + bGora + 2 * bok];
  const tef = Math.max(A / u, 2 * cOsi);
  // Trapez o łagodnych bokach skręca się jak prostokąt o średniej szerokości, z błędem do 1%. Przy stromych prostokąt jest wiotszy.
  const wspolne = { czesc: 'calosc', lita: true, b, h, A, u, tef, J: sztywnoscProstokata(b, h) } as const;
  if (tef >= Math.min(bDol, bGora, h)) return [razem([{ ...wspolne, scianki: [], Ak: 0, uk: 0 }])];
  // Obrys odsunięty do środka o t/2. Bok pochyły cofa się w poziomie o więcej niż pionowy.
  const polowa = (y: number) => bDol / 2 + m * y - (tef / 2) * (bok / h);
  const [dol, gora] = [tef / 2, h - tef / 2];
  const [a, c] = [polowa(dol), polowa(gora)];
  return [razem([{
    ...wspolne,
    scianki: obwodZNarozy([{ y: dol, z: -a }, { y: dol, z: a }, { y: gora, z: c }, { y: gora, z: -c }], [tef, tef, tef, tef]),
    Ak: (a + c) * (gora - dol),
    uk: 2 * (a + c) + (2 * (gora - dol) * bok) / h,
  }])];
}

/** Wsporniki płyty górnej leżą poza rurą i jej nie pomagają. */
export function rurySkrzynki(p: { b: number; h: number; tw: number; tg: number; td: number }, cOsi: number): PodzialNaRury[] {
  const { b, h } = p;
  const [A, u] = [b * h, 2 * (b + h)];
  const zastepcza = Math.max(A / u, 2 * cOsi);
  const [tw, tg, td] = wTrojke([p.tw, p.tg, p.td], (t) => Math.min(zastepcza, t));
  const [prawo, dol, gora] = [(b - tw) / 2, td / 2, h - tg / 2];
  const [szer, wys] = [2 * prawo, gora - dol];
  const Ak = szer * wys;
  const bredt = (4 * ((b - p.tw) * (h - (p.tg + p.td) / 2)) ** 2)
    / ((b - p.tw) / p.tg + (b - p.tw) / p.td + (2 * (h - (p.tg + p.td) / 2)) / p.tw);
  return [razem([{
    czesc: 'calosc', lita: false, b, h, A, u,
    scianki: obwodZNarozy([{ y: dol, z: -prawo }, { y: dol, z: prawo }, { y: gora, z: prawo }, { y: gora, z: -prawo }], [td, tw, tg, tw]),
    tef: Math.min(tw, tg, td), Ak, uk: 2 * (szer + wys), J: bredt,
  }])];
}

interface PolkaProstokatna {
  strona: Strona;
  zakres: Odcinek;
  grubosc: number;
}

/**
 * Teowy, kątowy i dwuteowy. Kolejno: sam środnik, środnik na całą wysokość z wysięgami osobno
 * i półki na całą szerokość ze środnikiem pomiędzy nimi. Część za wąska na rurę odpada z podziału.
 */
export function ruryOtwartego({ bw, h, polki }: { bw: number; h: number; polki: readonly PolkaProstokatna[] }, cOsi: number): PodzialNaRury[] {
  const srodnik = prostokatna('srodnik', wokolOsi(bw), 0, h, cOsi);
  const wysokosc = (p: PolkaProstokatna): [number, number] => (p.strona === 'dol' ? [0, p.grubosc] : [h - p.grubosc, h]);
  const wysiegi = polki.flatMap((p) => [{ od: p.zakres.od, do: -bw / 2 }, { od: bw / 2, do: p.zakres.do }]
    .filter((z) => z.do - z.od > 1e-9)
    .map((z) => prostokatna(p.strona, z, ...wysokosc(p), cOsi)));
  const pelnePolki = polki.map((p) => prostokatna(p.strona, p.zakres, ...wysokosc(p), cOsi));
  const od = polki.find((p) => p.strona === 'dol')?.grubosc ?? 0;
  const dokad = h - (polki.find((p) => p.strona === 'gora')?.grubosc ?? 0);
  const miedzyPolkami = prostokatna('srodnik', wokolOsi(bw), od, dokad, cOsi);
  const podzialy = [[srodnik, ...wysiegi], [miedzyPolkami, ...pelnePolki]].map((czesci) => czesci.filter((r) => r.Ak > 0));

  return [razem([srodnik]), ...podzialy.flatMap(([pierwsza, ...reszta]) => (pierwsza ? [razem([pierwsza, ...reszta])] : []))];
}

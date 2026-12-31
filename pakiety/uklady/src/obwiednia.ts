/**
 * Obwiednia całej ramy: w każdym miejscu każdego pręta największa i najmniejsza siła ze wszystkich kombinacji normy i układ, który ją daje.
 * Wykres liczy się tablicami, a podpis i zestawienie dokładnie, w miejscu, w którym wielomian ma ekstremum. Oba pytają tę samą funkcję.
 */
import { wyszukiwarka, type StanKombinacji, type Zakres } from '@strzemie/silnik';
import { najgorszaKombinacja, warunkiRamy, wersjeStanu, wKombinacji, type KombinacjaRamy, type RamaWKombinacjach, type Strona } from './rama.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { miejscaZerowe, pochodna, wartosc } from './wyniki.ts';

/** Siły przekrojowe pręta, które mają obwiednię. Znaki jak wszędzie w układzie: N dodatnie rozciąga. */
export type SilaPreta = 'N' | 'V' | 'M' | 'T' | 'Vbok' | 'Mbok';

/** Miejsce na pręcie. Na granicy przedziałów numer mówi, z której strony patrzymy, bo siła może tam skakać. */
export interface MiejscePreta {
  nr: number;
  /** m od początku pręta. */
  x: number;
  przedzial: number;
}

export interface ObwiedniaPreta {
  nr: number;
  /** Stacje, m. W miejscu, w którym coś się zmienia, są dwie. */
  x: Float64Array;
  przedzial: Int32Array;
  sily: Partial<Record<SilaPreta, Zakres>>;
}

export interface ObwiedniaRamy {
  stan: StanKombinacji;
  prety: ObwiedniaPreta[];
}

/** Na tyle części dzieli się pręt na wykresie. */
const CZESCI = 20;

function stacje(granice: Float64Array): Pick<ObwiedniaPreta, 'x' | 'przedzial'> {
  const L = granice[granice.length - 1]!;
  const x: number[] = [];
  const przedzial: number[] = [];
  for (let j = 0; j < granice.length - 1; j++) {
    const [a, b] = [granice[j]!, granice[j + 1]!];
    const ile = Math.max(1, Math.ceil(((b - a) / L) * CZESCI - 1e-9));
    for (let i = 0; i <= ile; i++) { x.push(i === ile ? b : a + ((b - a) * i) / ile); przedzial.push(j); }
  }
  return { x: Float64Array.from(x), przedzial: Int32Array.from(przedzial) };
}

const miejsceW = (r: RamaWKombinacjach, sila: SilaPreta, nr: number, przedzial: number): number =>
  (r.rama.przedzialy[nr]! + przedzial) * NA_PRZEDZIAL + WIELKOSCI.indexOf(sila) * WSPOLCZYNNIKI;

/** Siła w jednym miejscu jako funkcja stanu, do pytania o najgorszy układ. */
export function silaW(r: RamaWKombinacjach, sila: SilaPreta, { nr, x, przedzial }: MiejscePreta): (stan: Stan) => number {
  const p = miejsceW(r, sila, nr, przedzial);
  const t = x - r.rama.obciazenia.granice[nr]![przedzial]!;
  return ({ W }) => wartosc(W.subarray(p, p + WSPOLCZYNNIKI), t);
}

/** Zakres jednej siły w podanych stacjach kilku prętów, ze wszystkich wersji ramy naraz. */
function zakresW(r: RamaWKombinacjach, stan: StanKombinacji, sila: SilaPreta, prety: readonly Pick<ObwiedniaPreta, 'nr' | 'x' | 'przedzial'>[], strony?: readonly Strona[]): Zakres {
  const { rama: { obciazenia: { granice }, stany }, opis } = r;
  const n = prety.reduce((s, p) => s + p.x.length, 0);
  const [miejsca, t] = [new Int32Array(n), new Float64Array(n)];
  let i = 0;
  for (const { nr, x, przedzial } of prety) {
    for (let k = 0; k < x.length; k++, i++) {
      miejsca[i] = miejsceW(r, sila, nr, przedzial[k]!);
      t[i] = x[k]! - granice[nr]![przedzial[k]!]!;
    }
  }
  const kolumna = ({ W }: Stan): Float64Array => {
    const v = new Float64Array(n);
    for (let q = 0; q < n; q++) {
      const [p, s] = [miejsca[q]!, t[q]!];
      v[q] = W[p]! + s * (W[p + 1]! + s * (W[p + 2]! + s * (W[p + 3]! + s * (W[p + 4]! + s * W[p + 5]!))));
    }
    return v;
  };
  const szukaj = wyszukiwarka(warunkiRamy(r), r.przypadki, stan);
  const podstawa = stany.map(kolumna);
  const dodatki = new Map<readonly Stan[], Float64Array[]>();
  return wersjeStanu(r, stan).filter((w) => !strony || strony.includes(w.strona)).map(({ dodatek, znak }): Zakres => {
    let odPrzechylu = dodatek && dodatki.get(dodatek);
    if (dodatek && !odPrzechylu) dodatki.set(dodatek, (odPrzechylu = dodatek.map(kolumna)));
    return szukaj.zakres(podstawa.map((v, k) => {
      const zwrot = opis[k]!.zwrot ?? 1;
      const d = odPrzechylu?.[k];
      return d ? v.map((s, q) => zwrot * (s + znak * d[q]!)) : zwrot === 1 ? v : v.map((s) => -s);
    }));
  }).reduce((a, b) => ({ min: a.min.map((v, q) => Math.min(v, b.min[q]!)), max: a.max.map((v, q) => Math.max(v, b.max[q]!)) }));
}

/** Wszystkie pręty naraz. @param sily brak = moment, siła poprzeczna i podłużna */
export function obwiedniaRamy(r: RamaWKombinacjach, stan: StanKombinacji = 'sgn', sily: readonly SilaPreta[] = ['M', 'V', 'N']): ObwiedniaRamy {
  const prety = r.rama.obciazenia.granice.map((g, nr): ObwiedniaPreta => ({ nr, ...stacje(g), sily: {} }));
  for (const sila of sily) {
    const { min, max } = zakresW(r, stan, sila, prety);
    let od = 0;
    for (const p of prety) {
      const dokad = od + p.x.length;
      p.sily[sila] = { min: min.slice(od, dokad), max: max.slice(od, dokad) };
      od = dokad;
    }
  }
  return { stan, prety };
}

/** Skrajna siła i układ, w którym powstaje. */
export interface SilaSkrajna extends MiejscePreta {
  wartosc: number;
  kombinacja: KombinacjaRamy;
}

/** Najgorszy układ dla jednej siły w jednym miejscu. @param znak 1 = największa, -1 = najmniejsza */
export function skrajnaWMiejscu(r: RamaWKombinacjach, stan: StanKombinacji, sila: SilaPreta, gdzie: MiejscePreta, znak: 1 | -1, strony?: readonly Strona[]): SilaSkrajna {
  const f = silaW(r, sila, gdzie);
  const { skutek, ...kombinacja } = najgorszaKombinacja(r, stan, (s) => znak * f(s), strony);
  return { ...gdzie, wartosc: znak * skutek + 0, kombinacja };
}

/** Miejsce na pręcie w odległości x od początku. @param strona -1 = tuż przed, 1 = tuż za */
export function miejscePreta({ rama: { obciazenia: { granice } } }: RamaWKombinacjach, nr: number, x: number, strona: 1 | -1 = 1): MiejscePreta {
  const g = granice[nr]!;
  const L = g[g.length - 1]!;
  let przedzial = 0;
  while (przedzial < g.length - 2 && (strona === 1 ? x >= g[przedzial + 1]! - 1e-9 : x > g[przedzial + 1]! + 1e-9)) przedzial++;
  return { nr, x: Math.min(Math.max(x, 0), L), przedzial };
}

/** Siła, która dopiero w tej cyfrze jest większa, jest tą samą siłą. */
const TA_SAMA = 1e-9;
const NAJWIECEJ_KROKOW = 12;

/**
 * Skrajna siła na całym pręcie, dokładnie. Układ zmienia się wzdłuż pręta, więc szukamy po kolei: układ dla miejsca, w którym obwiednia ma
 * szczyt, ekstremum jego wielomianu, układ dla nowego miejsca. Wartość tylko rośnie, więc po kilku krokach stoi.
 */
export function skrajnaNaPrecie(r: RamaWKombinacjach, stan: StanKombinacji, sila: SilaPreta, nr: number, znak: 1 | -1, strony?: readonly Strona[]): SilaSkrajna {
  const { obciazenia: { granice } } = r.rama;
  const g = granice[nr]!;
  const { x, przedzial } = stacje(g);
  const zakres = zakresW(r, stan, sila, [{ nr, x, przedzial }], strony);
  // Po znaku skrajna jest zawsze największa.
  const w = znak === 1 ? zakres.max : zakres.min.map((v) => -v);
  const lepsza = (a: SilaSkrajna, b: SilaSkrajna) => (znak * (b.wartosc - a.wartosc) > TA_SAMA * Math.max(Math.abs(a.wartosc), 1e-3) ? b : a);
  const szczyt = (q: SilaSkrajna): SilaSkrajna => {
    let naj = q;
    for (let krok = 0; krok < NAJWIECEJ_KROKOW; krok++) {
      const [a, h] = [g[naj.przedzial]!, g[naj.przedzial + 1]! - g[naj.przedzial]!];
      const wielomian = Float64Array.from({ length: WSPOLCZYNNIKI }, (_, c) => {
        const p = miejsceW(r, sila, nr, naj.przedzial) + c;
        return wKombinacji(r, naj.kombinacja, ({ W }) => W[p]!);
      });
      const t = miejscaZerowe(pochodna(wielomian), h).reduce((m, v) => (znak * wartosc(wielomian, v) > znak * wartosc(wielomian, m) ? v : m), naj.x - a);
      const nowa = lepsza(naj, skrajnaWMiejscu(r, stan, sila, { nr, x: a + t, przedzial: naj.przedzial }, znak, strony));
      if (nowa === naj) break;
      naj = nowa;
    }
    return naj;
  };
  // Szczyt między stacjami może wygrać także obok trochę niższej stacji, więc poprawiamy każde miejscowe maksimum bliskie największemu.
  const [poziom, najnizej] = [Math.max(...w), Math.min(...w)];
  const wyzej = (i: number, j: number) => j < 0 || j >= w.length || w[i]! >= w[j]!;
  // Na płaskim odcinku wystarczy jego początek. Po drugiej stronie granicy jest już inny wielomian, więc tam patrzymy zawsze.
  const szczyty = Array.from(w.keys()).filter((i) => (i === 0 || w[i]! !== w[i - 1]! || przedzial[i] !== przedzial[i - 1]) && wyzej(i, i - 1) && wyzej(i, i + 1) && w[i]! >= poziom - 0.02 * (poziom - najnizej));
  return szczyty.map((i) => szczyt(skrajnaWMiejscu(r, stan, sila, { nr, x: x[i]!, przedzial: przedzial[i]! }, znak, strony))).reduce(lepsza);
}

/** Wszystkie siły w jednym miejscu w gotowym układzie: to są siły odpowiadające tej skrajnej. */
export function silyOdpowiadajace<S extends SilaPreta>(r: RamaWKombinacjach, kombinacja: KombinacjaRamy, gdzie: MiejscePreta, sily: readonly S[]): Record<S, number> {
  return Object.fromEntries(sily.map((s) => [s, wKombinacji(r, kombinacja, silaW(r, s, gdzie))])) as Record<S, number>;
}

/**
 * Obwiednia ramy dla ekranu: krzywe, podpisy i największe wartości. Wszystko z tej samej funkcji, z której biorą siły rygiel, słup i stopa.
 * Zwykła rama liczy się w tej samej klatce co ruch ręki, a duża w osobnym wątku.
 */
import type { StanKombinacji } from '@strzemie/silnik';
import {
  miejscePreta, obwiedniaRamy, ramaWKombinacjach, skladKombinacji, skrajnaNaPrecie, skrajnaWMiejscu, type ObwiedniaPreta, type RamaWKombinacjach, type SilaSkrajna, type SkladnikKombinacji, type Uklad,
} from '@strzemie/uklady';

export type Wielkosc = 'M' | 'V' | 'N';

export const WIELKOSCI = ['M', 'V', 'N'] as const satisfies readonly Wielkosc[];

/** Miejsce na pręcie i strona obwiedni: 1 = największa wartość, -1 = najmniejsza. */
export interface Wskazane {
  pret: string;
  x: number;
  znak: 1 | -1;
  co: Wielkosc;
}

export interface Podpisana {
  nr: number;
  x: number;
  wartosc: number;
  znak: 1 | -1;
}

export interface Obwiednie {
  stan: StanKombinacji;
  prety: ObwiedniaPreta[];
  /** Największa i najmniejsza siła na każdym pręcie, po numerze pręta. */
  skrajne: Record<Wielkosc, { min: number; max: number }>[];
  /** To, co podpisuje się na wykresie: końce i szczyt. */
  podpisy: Record<Wielkosc, Podpisana[]>;
}

type ZeStrona = SilaSkrajna & { znak: 1 | -1 };

const wieksza = (a: ZeStrona, b: ZeStrona): ZeStrona => (Math.abs(b.wartosc) > Math.abs(a.wartosc) * (1 + 1e-9) ? b : a);

/** null = rama nie stoi, więc nie ma w niej sił. */
export function policzObwiednie(u: Uklad, stan: StanKombinacji): Obwiednie | null {
  const r = ramaWKombinacjach(u);

  if (!r.ok) return null;
  const podpisy: Obwiednie['podpisy'] = { M: [], V: [], N: [] };
  const podpisz = (co: Wielkosc, { nr, x, wartosc, znak }: ZeStrona) => podpisy[co].push({ nr, x, wartosc, znak });

  const skrajne = r.rama.model.prety.map(({ nr, L }): Obwiednie['skrajne'][number] => {
    const na = (co: Wielkosc, znak: 1 | -1): ZeStrona => ({ ...skrajnaNaPrecie(r, stan, co, nr, znak), znak });

    const naKoncu = (co: Wielkosc, x: number): ZeStrona => {
      const m = miejscePreta(r, nr, x, x === 0 ? 1 : -1);
      const w = (znak: 1 | -1) => ({ ...skrajnaWMiejscu(r, stan, co, m, znak), znak });

      return wieksza(w(1), w(-1));
    };

    const zakres = { M: [na('M', -1), na('M', 1)], V: [na('V', -1), na('V', 1)], N: [na('N', -1), na('N', 1)] } as const satisfies Record<Wielkosc, readonly [ZeStrona, ZeStrona]>;

    for (const co of ['M', 'V'] as const) for (const x of [0, L]) podpisz(co, naKoncu(co, x));

    for (const s of zakres.M) if (s.x > 1e-3 * L && s.x < L - 1e-3 * L) podpisz('M', s);
    // Siła podłużna prawie się na pręcie nie zmienia, więc wystarcza jeden podpis.
    podpisz('N', wieksza(...zakres.N));

    return Object.fromEntries(WIELKOSCI.map((co) => [co, { min: zakres[co][0].wartosc, max: zakres[co][1].wartosc }])) as Obwiednie['skrajne'][number];
  });

  return { stan, prety: obwiedniaRamy(r, stan).prety, skrajne, podpisy };
}

/** Powyżej tylu prętów razy schematów rachunek nie mieści się w klatce, więc idzie do osobnego wątku. */
const W_TLE = 600;

export const jestDuza = (u: Uklad): boolean => u.prety.length * (u.przypadki.length + u.obciazenia.length / 2) > W_TLE;

const pamiec = new WeakMap<Uklad, Map<StanKombinacji, Obwiednie | null>>();

export function zapamietaj(u: Uklad, stan: StanKombinacji, o: Obwiednie | null): void {
  let wedlug = pamiec.get(u);

  if (!wedlug) pamiec.set(u, (wedlug = new Map()));
  wedlug.set(stan, o);
}

/** undefined = jeszcze nie policzona. */
export const gotowa = (u: Uklad, stan: StanKombinacji): Obwiednie | null | undefined => pamiec.get(u)?.get(stan);

export function obwiednie(u: Uklad, stan: StanKombinacji): Obwiednie | null {
  const jest = gotowa(u, stan);

  if (jest !== undefined) return jest;
  const o = policzObwiednie(u, stan);
  zapamietaj(u, stan, o);

  return o;
}

// ---------------------------------------------------------------- jedno miejsce

export interface WMiejscu {
  gdzie: Wskazane;
  sila: SilaSkrajna;
  sklad: SkladnikKombinacji[];
}

const rama = (u: Uklad): RamaWKombinacjach | null => {
  const r = ramaWKombinacjach(u);

  return r.ok ? r : null;
};

/** Kombinacja, z której jest wartość obwiedni w tym miejscu. */
export function wMiejscu(u: Uklad, stan: StanKombinacji, gdzie: Wskazane): WMiejscu | null {
  const r = rama(u);
  const nr = r?.rama.model.numerPreta.get(gdzie.pret);

  if (!r || nr === undefined) return null;
  const { L } = r.rama.model.prety[nr]!;
  const sila = skrajnaWMiejscu(r, stan, gdzie.co, miejscePreta(r, nr, gdzie.x, gdzie.x > L - 1e-6 ? -1 : 1), gdzie.znak);

  return { gdzie, sila, sklad: skladKombinacji(r, sila.kombinacja) };
}

/** Miejsce, o którym mówi zdanie na górze: największa wartość w całej ramie. */
export function najwieksze(u: Uklad, o: Obwiednie, co: Wielkosc): Wskazane & { wartosc: number } {
  const p = o.podpisy[co].reduce((a, b) => (Math.abs(b.wartosc) > Math.abs(a.wartosc) * (1 + 1e-9) ? b : a));

  return { pret: u.prety[p.nr]!.id, x: p.x, znak: p.znak, co, wartosc: p.wartosc };
}

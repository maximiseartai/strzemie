import type { StanKombinacji } from '@strzemie/silnik';
import {
  ciagiPretow, miejscePreta, obwiedniaRamy, ramaWKombinacjach, skladKombinacji, skrajnaNaPrecie, skrajnaWMiejscu, type ObwiedniaPreta, type Policzony, type RamaWKombinacjach, type SilaSkrajna, type SkladnikKombinacji, type Stan, type Uklad,
} from '@strzemie/uklady';

export type Wielkosc = 'M' | 'V' | 'N';

export const WIELKOSCI = ['M', 'V', 'N'] as const satisfies readonly Wielkosc[];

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
  skrajne: Record<Wielkosc, { min: number; max: number }>[];
  podpisy: Record<Wielkosc, Podpisana[]>;
}

type ZeStrona = SilaSkrajna & { znak: 1 | -1 };

const wieksza = (a: ZeStrona, b: ZeStrona): ZeStrona => (Math.abs(b.wartosc) > Math.abs(a.wartosc) * (1 + 1e-9) ? b : a);

export function policzObwiednie(u: Uklad, stan: StanKombinacji, poKroku: () => void = () => undefined): Obwiednie | null {
  const r = ramaWKombinacjach(u);

  if (!r.ok) return null;
  const podpisy: Obwiednie['podpisy'] = { M: [], V: [], N: [] };
  const podpisz = (co: Wielkosc, { nr, x, wartosc, znak }: ZeStrona) => podpisy[co].push({ nr, x, wartosc, znak });
  const { model } = r.rama;

  const zakresy = model.prety.map(({ nr }) => {
    poKroku();
    const na = (co: Wielkosc, znak: 1 | -1): ZeStrona => ({ ...skrajnaNaPrecie(r, stan, co, nr, znak), znak });

    return { M: [na('M', -1), na('M', 1)], V: [na('V', -1), na('V', 1)], N: [na('N', -1), na('N', 1)] } as const satisfies Record<Wielkosc, readonly [ZeStrona, ZeStrona]>;
  });

  for (const ciag of new Set(ciagiPretow(u).values())) {
    poKroku();
    const prety = ciag.map((id) => model.prety[model.numerPreta.get(id)!]!);
    const [pierwszy, ostatni] = [prety[0]!, prety.at(-1)!];

    const naKoncu = (co: Wielkosc, nr: number, x: number): ZeStrona => {
      const m = miejscePreta(r, nr, x, x === 0 ? 1 : -1);
      const w = (znak: 1 | -1) => ({ ...skrajnaWMiejscu(r, stan, co, m, znak), znak });

      return wieksza(w(1), w(-1));
    };

    for (const co of ['M', 'V'] as const) { podpisz(co, naKoncu(co, pierwszy.nr, 0)); podpisz(co, naKoncu(co, ostatni.nr, ostatni.L)); }

    const L = prety.reduce((s, p) => s + p.L, 0);
    const wCiagu = (s: ZeStrona) => prety.slice(0, prety.findIndex((p) => p.nr === s.nr)).reduce((q, p) => q + p.L, s.x);

    for (const znak of [-1, 1] as const) {
      const naj = prety.map((p) => zakresy[p.nr]!.M[znak === 1 ? 1 : 0]).reduce((a, b) => (znak * (b.wartosc - a.wartosc) > 1e-9 ? b : a));

      if (wCiagu(naj) > 1e-3 * L && wCiagu(naj) < L - 1e-3 * L) podpisz('M', naj);
    }

    podpisz('N', prety.flatMap((p) => zakresy[p.nr]!.N).reduce(wieksza));
  }

  const skrajne = zakresy.map((zakres) => Object.fromEntries(WIELKOSCI.map((co) => [co, { min: zakres[co][0].wartosc, max: zakres[co][1].wartosc }])) as Obwiednie['skrajne'][number]);

  return { stan, prety: obwiedniaRamy(r, stan).prety, skrajne, podpisy };
}

const W_TLE = 450;

const PRZEJAZD_JAK_PRZYPADKOW = 20;

export const jestDuza = (u: Uklad): boolean => u.prety.length * (u.przypadki.length + u.obciazenia.reduce((s, o) => s + (o.rodzaj === 'pojazd' && o.przejazd ? PRZEJAZD_JAK_PRZYPADKOW : 1 / 2), 0)) > W_TLE;

const pamiec = new WeakMap<Uklad, Map<StanKombinacji, Obwiednie | null>>();

export function zapamietaj(u: Uklad, stan: StanKombinacji, o: Obwiednie | null): void {
  let wedlug = pamiec.get(u);

  if (!wedlug) pamiec.set(u, (wedlug = new Map<StanKombinacji, Obwiednie | null>()));
  wedlug.set(stan, o);
}

export const gotowa = (u: Uklad, stan: StanKombinacji): Obwiednie | null | undefined => pamiec.get(u)?.get(stan);

export function obwiednie(u: Uklad, stan: StanKombinacji): Obwiednie | null {
  const jest = gotowa(u, stan);

  if (jest !== undefined) return jest;
  const o = policzObwiednie(u, stan);
  zapamietaj(u, stan, o);

  return o;
}

export interface WMiejscu {
  gdzie: Wskazane;
  sila: SilaSkrajna;
  sklad: SkladnikKombinacji[];
}

const rama = (u: Uklad): RamaWKombinacjach | null => {
  const r = ramaWKombinacjach(u);

  return r.ok ? r : null;
};

export function wMiejscu(u: Uklad, stan: StanKombinacji, gdzie: Wskazane): WMiejscu | null {
  const r = rama(u);
  const nr = r?.rama.model.numerPreta.get(gdzie.pret);

  if (!r || nr === undefined) return null;
  const { L } = r.rama.model.prety[nr]!;
  const sila = skrajnaWMiejscu(r, stan, gdzie.co, miejscePreta(r, nr, gdzie.x, gdzie.x > L - 1e-6 ? -1 : 1), gdzie.znak);

  return { gdzie, sila, sklad: skladKombinacji(r, sila.kombinacja) };
}

export function najwieksze(u: Uklad, o: Obwiednie, co: Wielkosc): Wskazane & { wartosc: number } {
  const p = o.podpisy[co].reduce((a, b) => (Math.abs(b.wartosc) > Math.abs(a.wartosc) * (1 + 1e-9) ? b : a));

  return { pret: u.prety[p.nr]!.id, x: p.x, znak: p.znak, co, wartosc: p.wartosc };
}

export type Pokaz = 'obwiednia' | 'razem' | { schemat: string };

export interface RamaNaEkranie {
  policzony: Policzony;
  teraz: Stan;
  obwiednia?: Obwiednie;
}

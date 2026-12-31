import type { SilyStopy, StanKombinacji } from '@strzemie/silnik';
import {
  ramaWKombinacjach, zestawienieRygli, zestawienieSlupow, zestawienieStop, type KomorkaRygla, type KomorkaZestawienia, type RamaWKombinacjach, type SkrajnaSlupa, type SkrajnaStopy, type Uklad, type ZestawienieRygla,
  type ZestawienieSlupa, type ZestawienieStopy,
} from '@strzemie/uklady';

export interface Zestawienia {
  r: RamaWKombinacjach;
  rygle: ZestawienieRygla[];
  slupy: ZestawienieSlupa[];
  stopy: ZestawienieStopy[];
}

const pamiec = new WeakMap<Uklad, Map<StanKombinacji, Zestawienia | null>>();

function policz(u: Uklad, stan: StanKombinacji): Zestawienia | null {
  const r = ramaWKombinacjach(u);

  return r.ok ? { r, rygle: zestawienieRygli(r, stan), slupy: zestawienieSlupow(r, stan), stopy: zestawienieStop(r, stan) } : null;
}

export function zestawienia(u: Uklad, stan: StanKombinacji): Zestawienia | null {
  const wedlug = pamiec.get(u) ?? new Map<StanKombinacji, Zestawienia | null>();
  pamiec.set(u, wedlug);
  const jest = wedlug.get(stan);

  if (jest !== undefined) return jest;
  const z = policz(u, stan);
  wedlug.set(stan, z);

  return z;
}

export const SKRAJNE_SLUPA = [
  { co: 'Mmax', nazwa: 'M max, kNm', glowna: 'M' }, { co: 'Mmin', nazwa: 'M min, kNm', glowna: 'M' }, { co: 'Nmax', nazwa: 'N max, kN', glowna: 'N' }, { co: 'Nmin', nazwa: 'N min, kN', glowna: 'N' },
] as const satisfies readonly { co: SkrajnaSlupa; nazwa: string; glowna: 'M' | 'N' }[];

const W_KTORA_STRONE: Record<SkrajnaSlupa, 1 | -1> = { Mmax: 1, Mmin: -1, Nmax: -1, Nmin: 1 };

export type NajgorszySlup = Omit<ZestawienieSlupa, 'strona'>;

export function najgorszeSlupy(slupy: readonly ZestawienieSlupa[]): NajgorszySlup[] {
  return [...Map.groupBy(slupy, (s) => s.pret)].map(([pret, wersje]) => {
    const naj = (co: SkrajnaSlupa): KomorkaZestawienia | null => wersje.map((s) => s[co]).reduce((a, b) => (b && (!a || W_KTORA_STRONE[co] * (b.wartosc - a.wartosc) > 1e-9) ? b : a));

    return { pret, Mmax: naj('Mmax'), Mmin: naj('Mmin'), Nmax: naj('Nmax'), Nmin: naj('Nmin') };
  });
}

export const ZESTAW_STOPY: Record<SkrajnaStopy, string> = { Nmax: 'N max', Nmin: 'N min', Mmax: 'M max', Mmin: 'M min', MBmax: 'M max z płaszczyzny', MBmin: 'M min z płaszczyzny' };

const MIARA_STOPY: Record<SkrajnaStopy, (s: SilyStopy) => number> = { Nmax: (s) => s.V, Nmin: (s) => -s.V, Mmax: (s) => s.M.L, Mmin: (s) => -s.M.L, MBmax: (s) => s.M.B, MBmin: (s) => -s.M.B };

const KOLEJNOSC_STOPY = ['Nmax', 'Nmin', 'Mmax', 'Mmin', 'MBmax', 'MBmin'] as const satisfies readonly SkrajnaStopy[];

export type ZestawStopy = ZestawienieStopy['zestawy'][number];

export const zPlaszczyzny = ({ co }: Pick<ZestawStopy, 'co'>): 'B' | 'L' => (co === 'MBmax' || co === 'MBmin' ? 'B' : 'L');

export function najgorszeStopy(stopy: readonly ZestawienieStopy[]): { wezel: string; zestawy: ZestawStopy[] }[] {
  return [...Map.groupBy(stopy, (s) => s.wezel)].map(([wezel, wersje]) => {
    const wszystkie = wersje.flatMap((s) => s.zestawy);

    return {
      wezel, zestawy: KOLEJNOSC_STOPY.flatMap((co) => {
        const swoje = wszystkie.filter((z) => z.co === co);

        return swoje.length === 0 ? [] : [swoje.reduce((a, b) => (MIARA_STOPY[co](b.sily) > MIARA_STOPY[co](a.sily) + 1e-9 ? b : a))];
      }),
    };
  });
}

export const najwiekszyMomentRygla = ({ ML, MP, Mmax }: ZestawienieRygla): KomorkaRygla => [ML, MP, Mmax].reduce((a, b) => (Math.abs(b.wartosc) > Math.abs(a.wartosc) ? b : a));

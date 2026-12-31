import type { Material, Pret, PrzekrojUkladu, Uklad } from '@strzemie/uklady';
import { liczba, zapis, zJednostka } from '../../format.ts';
import { wymiaryZewnetrzne } from '../../przekroj/nazwa.ts';
import type { Obliczona } from '../../uklad/wynik.ts';

export function wymiaryPrzekroju(s: PrzekrojUkladu): string {
  switch (s.rodzaj) {
    case 'ksztalt': return s.ksztalt.ksztalt === 'teowy' ? `${liczba(s.ksztalt.bw, 'wymiar')} × ${zJednostka(s.ksztalt.h, 'wymiar')}` : wymiaryZewnetrzne(s.ksztalt);
    case 'kolo': return `⌀${zJednostka(s.srednica, 'wymiar')}`;
    case 'wlasny': return s.nazwa || 'własny';
    case 'sztywnosc': return s.nazwa || 'sztywność';
    default: return s satisfies never;
  }
}

export const nazwaMaterialu = (m: Material | undefined): string => (!m ? '–' : m.rodzaj === 'beton' ? m.beton : m.nazwa || `E = ${zapis(m.E / 1000, 0)}\u202fGPa`);

export interface TypPreta {
  readonly klucz: string;
  readonly wymiary: string;
  readonly material: string;
  readonly prety: readonly Pret[];
  readonly poleCm2: number;
  readonly bezwladnoscCm4: number;
  readonly ciezarKNm: number;
}

const CM2_NA_M2 = 1e4;

const CM4_NA_M4 = 1e8;

export function typyPretow(u: Uklad, { policzony: { model } }: Obliczona): TypPreta[] {
  return [...Map.groupBy(u.prety, (p) => `${p.przekroj} ${p.material ?? ''}`)].map(([klucz, prety]) => {
    const { cechy } = model.prety[model.numerPreta.get(prety[0]!.id)!]!;
    const s = u.przekroje.find((q) => q.id === prety[0]!.przekroj)!;
    const maPole = s.rodzaj !== 'sztywnosc';

    return {
      klucz, prety, wymiary: wymiaryPrzekroju(s), material: nazwaMaterialu(u.materialy.find((m) => m.id === prety[0]!.material)),
      poleCm2: maPole ? cechy.A * CM2_NA_M2 : NaN, bezwladnoscCm4: maPole ? cechy.I * CM4_NA_M4 : NaN, ciezarKNm: cechy.ciezar,
    };
  });
}

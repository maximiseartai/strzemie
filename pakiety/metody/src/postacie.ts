import type { Drgania, Postac } from './drgania.ts';

export type SkalaPostaci = 'pierwsza' | 'najwieksza';

const ZNIKOMA = 1e-6;

export function amplitudyPostaci({ A }: Postac, skala: SkalaPostaci): number[] {
  const najwieksza = A.reduce((naj, a) => (Math.abs(a) > Math.abs(naj) * (1 + 1e-9) ? a : naj), 0);
  const pierwsza = A.find((a) => Math.abs(a) > ZNIKOMA * Math.abs(najwieksza)) ?? najwieksza;
  const jeden = skala === 'pierwsza' ? pierwsza : najwieksza;

  return A.map((a) => (Math.abs(a) > ZNIKOMA * Math.abs(najwieksza) ? a / jeden : 0));
}

export interface SkladnikOrtogonalnosci {
  masaKg: number;
  a: number;
  b: number;
}

export interface Ortogonalnosc {
  pierwsza: number;
  druga: number;
  skladniki: SkladnikOrtogonalnosci[];
  sumaKg: number;
  sumaWartosciKg: number;
}

export function ortogonalnosc({ M, postacie }: Pick<Drgania, 'M' | 'postacie'>, skala: SkalaPostaci, ilePostaci = postacie.length): Ortogonalnosc[] {
  const amplitudy = postacie.slice(0, ilePostaci).map((postac) => amplitudyPostaci(postac, skala));

  return amplitudy.flatMap((A, pierwsza) => amplitudy.slice(pierwsza + 1).map((B, dalej): Ortogonalnosc => {
    const skladniki = M.flatMap((wiersz, i) => wiersz.flatMap((masaTon, k) => (masaTon === 0 ? [] : [{ masaKg: 1000 * masaTon, a: A[i]!, b: B[k]! }])));
    const iloczyny = skladniki.map(({ masaKg, a, b }) => masaKg * a * b);

    return {
      pierwsza,
      druga: pierwsza + 1 + dalej,
      skladniki,
      sumaKg: iloczyny.reduce((suma, v) => suma + v, 0),
      sumaWartosciKg: iloczyny.reduce((suma, v) => suma + Math.abs(v), 0),
    };
  }));
}

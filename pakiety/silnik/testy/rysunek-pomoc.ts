import type { ElementRysunku, RysunekZbrojenia } from '../src/index.ts';

export const kgNaMetr = (srednica: number): number => (Math.PI * srednica ** 2 * 7850) / 4e6;

const WZOR_PODPISU = /^(\d+)⌀([\d,]+)(?: co [\d,]+)? {2}L = (\d+)$/;

export interface PodpisPreta {
  readonly sztuk: number;
  readonly srednica: number;
  readonly dlugosc: number;
}

export const elementyRysunku = (r: RysunekZbrojenia): ElementRysunku[] => r.narysuj({ widok: 50, przekroj: 25 }).flatMap((c) => c.elementy);

export function podpisyPretow(elementy: readonly ElementRysunku[]): PodpisPreta[] {
  return elementy.flatMap((e): PodpisPreta[] => {
    const m = e.typ === 'tekst' ? WZOR_PODPISU.exec(e.tresc) : null;

    return m ? [{ sztuk: Number(m[1]), srednica: Number(m[2]!.replace(',', '.')), dlugosc: Number(m[3]) }] : [];
  });
}

export const masaPodpisow = (podpisy: readonly PodpisPreta[]): number => podpisy.reduce((s, p) => s + (p.sztuk * p.dlugosc * kgNaMetr(p.srednica)) / 1000, 0);

import { zasieg, type ElementRysunku } from './dxf.ts';

const PISMO_NA_WYDRUKU = 2.5;

const SKALE_DXF = [20, 25, 50, 100, 200] as const;

const POLE_A3 = { szerokosc: 390, wysokosc: 260 } as const;

export const pismoWSkali = (skala: number): number => PISMO_NA_WYDRUKU * skala;

export function skalaNaA3(rysunkiW: (skala: number) => readonly (readonly ElementRysunku[])[]): number {
  const miesciSie = (skala: number): boolean => rysunkiW(skala).every((elementy) => {
    const { min, max } = zasieg(elementy);

    return max[0] - min[0] <= POLE_A3.szerokosc * skala && max[1] - min[1] <= POLE_A3.wysokosc * skala;
  });

  return SKALE_DXF.find(miesciSie) ?? SKALE_DXF.at(-1)!;
}

export const BELKA_OD = 3;

export const HEFT_240 = 'DAfStb, zeszyt 240, ramię sił w belce-ścianie';

export type Uklad = 'jedno' | 'skrajne' | 'srodkowe' | 'wspornik';

interface WzorRamienia {
  readonly wysoka: number;
  readonly smukla: { readonly udzial: number; readonly odejmowana: number };
}

export const RAMIE: Readonly<Record<Exclude<Uklad, 'wspornik'>, WzorRamienia>> = {
  jedno: { wysoka: 0.6, smukla: { udzial: 0.3, odejmowana: 3 } },
  skrajne: { wysoka: 0.45, smukla: { udzial: 0.5, odejmowana: 1.9 } },
  srodkowe: { wysoka: 0.4, smukla: { udzial: 0.5, odejmowana: 1.8 } },
};

export const WSPORNIK = { wysoki: 0.85, zDlugosci: 0.65, zGrubosci: 0.1 } as const;

interface MiejsceRamienia {
  readonly h: number;
  readonly L: number;
  readonly uklad: Uklad;
}

export function ramieTarczy({ h, L, uklad }: MiejsceRamienia): number {
  if (uklad === 'wspornik') return h >= 2 * L ? WSPORNIK.wysoki * L : WSPORNIK.zDlugosci * L + WSPORNIK.zGrubosci * h;
  const { wysoka, smukla: { udzial, odejmowana } } = RAMIE[uklad];

  return h >= L ? wysoka * L : udzial * h * (odejmowana - h / L);
}

export const ogranicz = (v: number, [od, dokad]: readonly [od: number, dokad: number]): number => Math.min(Math.max(v, od), dokad);

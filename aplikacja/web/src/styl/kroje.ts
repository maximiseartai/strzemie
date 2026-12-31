export const KROJE_EKRANU = ['--kroj', '--kroj-waski'] as const;

const PO_ZNAKU_Z_KAZDEGO_PLIKU_KROJU = 'aąγ≤';

export async function krojeEkranuWczytane(): Promise<void> {
  const tokeny = getComputedStyle(document.documentElement);

  await Promise.allSettled(KROJE_EKRANU.map((kroj) => document.fonts.load(`1rem ${tokeny.getPropertyValue(kroj)}`, PO_ZNAKU_Z_KAZDEGO_PLIKU_KROJU)));
}

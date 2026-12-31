import { describe, expect, it } from 'vitest';

import { wGranicach } from '../src/dane/granice.ts';
import { KCT, odczytaj } from '../src/pozar/materialy.ts';

describe('wczytanie silnika niczego nie liczy na zapas, bo płaci za to każdy start programu i każdy wątek', () => {
  it('ta sama granica to jeden schemat, a zdanie w błędzie zostaje', () => {
    expect(wGranicach('kat')).toBe(wGranicach('kat'));
    expect(wGranicach('kat').safeParse(400).error?.issues.map((i) => i.message)).toEqual(['Kąt: od −360 do 360\u202f°.']);
  });

  it('tablica własności w ogniu powstaje przy pierwszym odczycie', () => {
    expect(KCT.tablica).toBeNull();
    expect(odczytaj(KCT, 350)).toBe(0.5);
    expect(KCT.tablica).not.toBeNull();
  });
});

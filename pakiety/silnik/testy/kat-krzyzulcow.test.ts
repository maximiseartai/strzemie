import { describe, expect, it } from 'vitest';
import type { Projekt } from '../src/index.ts';
import { przechodziGdyPrzechodziReczny, zDobranymKatem, zNajlepszymRecznym } from './cot-dobrany.ts';
import { mocnoScinana, type Los } from './mocno-scinana.ts';
import { liniowe, losowe, sila } from './pomoc.ts';

const skrecana = (r: Los) => (p: Projekt) => {
  const g = p.obciazenia[0]!;

  if (g.rodzaj !== 'liniowe') throw new Error('obciążenie');
  [g.q1, g.q2, g.mimosrod] = [g.q1 / 3, g.q2 / 3, r.miedzy(20, 150)];
};

describe('cot θ dobrany przez program', () => {
  it.each([
    ['obciążenie równomierne', () => () => {}],
    ['siła blisko podpory', (r: Los) => (p: Projekt) => {
      p.obciazenia = [liniowe('g', 'G', r.miedzy(20, 120), 0, p.belka.dlugosc), sila('P', 'G', r.miedzy(0.3, 1.2), r.miedzy(100, 700))];

      for (const s of p.belka.podpory) s.zakotwienie = 1200;
    }],
  ] as const)('nie jest gorszy od żadnego wybranego ręcznie: %s', (_, zmien) => {
    const r = losowe(12);

    for (let k = 0; k < 40; k++) {
      const p = mocnoScinana(r, zmien(r));
      expect(zDobranymKatem(p, 'scinanie'), `belka ${k}`).toBeLessThanOrEqual(zNajlepszymRecznym(p, 'scinanie') * (1 + 1e-9));
    }
  });

  it('ze skręcaniem przechodzi zawsze, gdy przechodzi któryś ręczny', () => przechodziGdyPrzechodziReczny('scinanieISkrecanie', skrecana));
});

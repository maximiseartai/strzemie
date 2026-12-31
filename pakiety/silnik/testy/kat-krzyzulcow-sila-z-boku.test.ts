import { describe, it } from 'vitest';
import type { Projekt } from '../src/index.ts';
import { przechodziGdyPrzechodziReczny } from './cot-dobrany.ts';
import type { Los } from './mocno-scinana.ts';
import { liniowe } from './pomoc.ts';

const wBok = (r: Los) => (p: Projekt) => {
  const g = p.obciazenia[0]!;

  if (g.rodzaj !== 'liniowe') throw new Error('obciążenie');
  p.obciazenia.push({ ...liniowe('w', 'G', r.miedzy(0.1, 0.4) * g.q1, 0, p.belka.dlugosc), kat: 90 } as typeof g);
};

describe('cot θ dobrany przez program', () => {
  it('z siłą z boku przechodzi zawsze, gdy przechodzi któryś ręczny', () => przechodziGdyPrzechodziReczny('scinanie', wBok));
});

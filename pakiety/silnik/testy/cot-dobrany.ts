import { expect } from 'vitest';

import { analizuj, type Projekt } from '../src/index.ts';

import { mocnoScinana, type Los } from './mocno-scinana.ts';
import { losowe } from './pomoc.ts';

const zCot = (p: Projekt, cotTheta: number | null): Projekt => ({ ...p, parametry: { ...p.parametry, cotTheta } });

const KATY = [1, 1.15, 1.3, 1.45, 1.6, 1.8, 2];

const razy = (p: Projekt, ile: number): Projekt => ({ ...p, obciazenia: p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * ile, q2: o.q2 * ile } : o)) });

const wytezenie = (p: Projekt, id: string): number => {
  const w = analizuj(p);

  if (!w.ok) throw new Error('belka nie stoi');

  return w.analiza.sprawdzenia.find((s) => s.id === id)!.wytezenie;
};

export const zDobranymKatem = (p: Projekt, id: string): number => wytezenie(zCot(p, null), id);

export const zNajlepszymRecznym = (p: Projekt, id: string): number => Math.min(...KATY.map((c) => wytezenie(zCot(p, c), id)));

export function przechodziGdyPrzechodziReczny(id: string, zmien: (r: Los) => (p: Projekt) => void): void {
  const r = losowe(13);
  let naGranicy = 0;

  for (let k = 0; k < 24; k++) {
    const p = mocnoScinana(r, (q) => {
      zmien(r)(q);
      q.zbrojenie.prety.push({ id: 'b', polozenie: 'bok', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: q.belka.dlugosc });
    });

    const tuzPodGranica = razy(p, 0.98 / zNajlepszymRecznym(p, id));
    const reczny = zNajlepszymRecznym(tuzPodGranica, id);

    if (reczny > 1) continue;
    naGranicy += Number(reczny > 0.9);
    expect(zDobranymKatem(tuzPodGranica, id), `belka ${k}, ręcznie ${reczny}`).toBeLessThanOrEqual(1 + 1e-9);
  }

  expect(naGranicy).toBeGreaterThan(12);
}

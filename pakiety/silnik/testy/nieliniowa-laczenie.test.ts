import { describe, expect, it } from 'vitest';
import { nosnoscProby, nowyProjekt, zbudujModel, type Projekt } from '../src/index.ts';

/** Belka 4 m z siłą blisko podpory na mimośrodzie `e` mm. Dużo prętów, więc niszczy ją ścinanie ze skręcaniem, a nie zginanie. */
function mnoznik(przekroj: Projekt['przekroj'], e: number): number {
  const p = nowyProjekt();
  p.ciezarWlasny = false;
  p.belka.dlugosc = 4;
  p.belka.podpory[1]!.x = 4;
  p.przekroj = przekroj;
  p.zbrojenie.prety = (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 32, odX: 0, doX: 4 }));
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 4, srednica: 8, ramiona: 2, rozstaw: 150 }];
  p.obciazenia = [{ id: 'P', nazwa: 'P', dzialanie: 'A', rodzaj: 'sila', x: 1.6, P: 100, mimosrod: e }];
  const w = nosnoscProby(zbudujModel(p), { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return w.mnoznik;
}

const PELNY = { ksztalt: 'prostokat', b: 300, h: 500 } as const;
const SKRZYNKA = { ksztalt: 'skrzynkowy', b: 500, h: 500, tw: 100, tg: 100, td: 100, wspornik: 0 } as const;

describe('ścinanie razem ze skręcaniem', () => {
  it.each([['pełny', PELNY], ['skrzynkowy', SKRZYNKA]] as const)('przekrój %s: im większy mimośród, tym mniejsza siła niszczy belkę, bez skoków', (_, przekroj) => {
    const mimosrody = Array.from({ length: 31 }, (_, i) => i * 10);
    const sily = mimosrody.map((e) => mnoznik(przekroj, e));
    for (let i = 1; i < sily.length; i++) {
      expect(sily[i]!).toBeLessThanOrEqual(sily[i - 1]! * (1 + 1e-6));
      expect(sily[i]!).toBeGreaterThan(sily[i - 1]! * 0.88);
    }
    expect(mnoznik(przekroj, 0.01) / sily[0]!).toBeCloseTo(1, 3);
  });

  it('mały moment skręcający prawie nie osłabia przekroju pełnego, a skrzynkę osłabia od razu', () => {
    const spadek = (przekroj: Projekt['przekroj']) => 1 - mnoznik(przekroj, 10) / mnoznik(przekroj, 0);
    expect(spadek(PELNY)).toBeLessThan(0.01);
    expect(spadek(SKRZYNKA)).toBeGreaterThan(0.01);
  });
});

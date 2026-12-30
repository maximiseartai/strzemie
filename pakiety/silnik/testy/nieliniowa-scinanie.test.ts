/** Własności nośności na ścinanie poza zakresem badań: bez skoków i bez wzrostu tam, gdzie powinna maleć. */
import { describe, expect, it } from 'vitest';
import { nosnoscProby, nowyProjekt, zbudujModel, type Obciazenie } from '../src/index.ts';

const B = 300;
const D = 0.4625;

interface Belka { aDoD: number; szerokoscPodpory?: number; strzemiona?: { srednica: number; rozstaw: number }; prety?: number }

/** Siła niszcząca belki 300×500 z dwiema siłami w odległości a od podpór, kN. Mocna stal, więc decyduje ścinanie. */
function nosnosc({ aDoD, szerokoscPodpory = 0, strzemiona, prety = 6 }: Belka): number {
  const L = 6;
  const p = nowyProjekt();
  p.ciezarWlasny = false;
  p.belka.dlugosc = L;
  p.belka.podpory[1]!.x = L;
  p.belka.podpory.forEach((s) => { s.szerokosc = szerokoscPodpory; });
  p.przekroj = { ksztalt: 'prostokat', b: B, h: 500 };
  p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: prety, srednica: 25, odX: 0, doX: L }];
  p.zbrojenie.strzemiona = strzemiona ? [{ id: 's', odX: 0, doX: L, ramiona: 2, ...strzemiona }] : [];
  p.obciazenia = [aDoD * D, L - aDoD * D].map((x, i): Obciazenie => ({ id: `P${i}`, nazwa: 'P', dzialanie: 'A', rodzaj: 'sila', x, P: 100, mimosrod: 0 }));
  const model = zbudujModel(p);
  const w = nosnoscProby({ ...model, stal: { ...model.stal, fyk: 1500 } }, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  expect(w.postac).toBe('scinanie');
  return 100 * w.mnoznik;
}

const ODLEGLOSCI = Array.from({ length: 46 }, (_, i) => 0.5 + i * 0.1);

describe('siła blisko podpory', () => {
  for (const [nazwa, strzemiona] of [['bez strzemion', undefined], ['ze strzemionami', { srednica: 8, rozstaw: 150 }]] as const) {
    it(`${nazwa}: im dalej od podpory stoi siła, tym mniej belka uniesie`, () => {
      const sily = ODLEGLOSCI.map((aDoD) => nosnosc({ aDoD, ...(strzemiona && { strzemiona }) }));
      for (let i = 1; i < sily.length; i++) expect(sily[i]! / sily[i - 1]!, `a/d = ${ODLEGLOSCI[i]!.toFixed(1)}`).toBeLessThan(1.002);
    });

    it(`${nazwa}: przy a/d = 2,5 krzyżulec przechodzi w długą belkę bez skoku`, () => {
      const [przed, po] = [2.49, 2.51].map((aDoD) => nosnosc({ aDoD, ...(strzemiona && { strzemiona }) }));
      expect(Math.abs(przed! / po! - 1)).toBeLessThan(0.03);
    });
  }

  it('przy a/d = 1 belka niesie co najmniej 3 razy więcej niż przy a/d = 3, jak u Leonhardta i Walthera (1,33 do 0,24)', () => {
    expect(nosnosc({ aDoD: 1 }) / nosnosc({ aDoD: 3 })).toBeGreaterThan(3);
  });

  it('strzemiona nie osłabiają krótkiej belki, a pomagają tym bardziej, im dalej od podpory stoi siła', () => {
    const przyrost = (aDoD: number) => nosnosc({ aDoD, strzemiona: { srednica: 8, rozstaw: 100 } }) - nosnosc({ aDoD });
    // Strzemię podnosi pręty o swoją średnicę, więc sama belka jest o 1,7% niższa.
    expect(przyrost(0.5) / nosnosc({ aDoD: 0.5 })).toBeGreaterThan(-0.02);
    expect(przyrost(1.6)).toBeGreaterThan(1.5 * przyrost(1));
  });

  it('szersza podpora wzmacnia krzyżulec, a długiej belce nic nie daje', () => {
    expect(nosnosc({ aDoD: 1.2, szerokoscPodpory: 300 })).toBeGreaterThan(1.2 * nosnosc({ aDoD: 1.2, szerokoscPodpory: 100 }));
    expect(nosnosc({ aDoD: 3, szerokoscPodpory: 300 }) / nosnosc({ aDoD: 3, szerokoscPodpory: 100 })).toBeCloseTo(1, 2);
  });
});

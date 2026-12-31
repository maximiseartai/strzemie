import { describe, expect, it } from 'vitest';
import { miejscePreta, obwiedniaRamy, ramaWKombinacjach, skrajnaWMiejscu, type ObciazenieUkladu, type RamaWKombinacjach, type Uklad } from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';
import { EI, losowe, p, PRZEGUB, uklad, w, WALEK } from './pomoc.ts';

const [L, Q, OSIADA_MM] = [6, 12, 20];

const GAMMA = { sup: 1.35, inf: 1 } as const;

function wKombinacjach(u: Uklad): RamaWKombinacjach {
  const r = ramaWKombinacjach(u, undefined, null);

  if (!r.ok) throw new Error(r.uwagi[0]!.tresc);

  return r;
}

const osiadanie = (wezel: string, mm: number, przypadek: string, id: string): ObciazenieUkladu => ({ id, przypadek, rodzaj: 'osiadanie', wezel, ruch: { y: -mm } });

const obwiednieM = (u: Uklad): number[] => obwiedniaRamy(wKombinacjach(u), 'sgn', ['M']).prety.flatMap(({ sily: { M } }) => [...M!.min, ...M!.max]);

describe('osiadanie podpory w kombinacjach', () => {
  const belka = (idSchematu: string, wJednymSchemacie = false): Uklad => uklad({
    wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK), w('C', 2 * L, 0, WALEK)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')],
    obciazenia: [
      { rodzaj: 'liniowe', prety: ['AB', 'BC'], x1: 0, x2: 2 * L, q1: Q, q2: Q, przypadek: 'G' }, { ...osiadanie('B', OSIADA_MM, wJednymSchemacie ? 'G' : idSchematu, 'os') },
    ],
  });

  const odObciazenia = -(Q * L ** 2) / 8;
  const odOsiadania = (3 * EI * (OSIADA_MM / 1000)) / L ** 2;

  it.each([['osiadanie', false], ['STA2', false], ['w schemacie razem z siłami', true]] as const)('belka dwuprzęsłowa, schemat „%s”: środkowa podpora osiada, więc odciąża, i nośność na to nie liczy', (id, razem) => {
    const r = wKombinacjach(belka(id, razem));
    const nad = miejscePreta(r, 1, 0);

    expect(skrajnaWMiejscu(r, 'sgn', 'M', nad, -1).wartosc).toBeCloseTo(GAMMA.sup * odObciazenia, 6);
    expect(skrajnaWMiejscu(r, 'sgn', 'M', nad, 1).wartosc).toBeCloseTo(GAMMA.inf * odObciazenia + GAMMA.sup * odOsiadania, 6);
  });

  it('losowe ramy: nazwa schematu osiadania i to, z czym je wpisano, nie zmieniają obwiedni', () => {
    let wrazliwe = 0;

    for (let ziarno = 1; ziarno <= 12; ziarno++) {
      const rama = losowaRama(ziarno);
      const mm = losowe(ziarno).miedzy(5, 30);

      const zOsiadaniem = (schemat: string): Uklad => ({
        ...rama, obciazenia: [...rama.obciazenia, osiadanie('A0', mm, schemat, 'os')],
        przypadki: rama.przypadki.some((q) => q.id === schemat) ? rama.przypadki : [...rama.przypadki, { id: schemat, nazwa: '', dzialanie: 'G' }],
      });

      const wzor = obwiednieM(zOsiadaniem('osiadanie'));

      const bez = obwiednieM(rama);

      if (wzor.some((v, i) => Math.abs(v - bez[i]!) > 0.5)) wrazliwe++;

      for (const schemat of ['STA9', 'STA1', 'STA2']) obwiednieM(zOsiadaniem(schemat)).forEach((v, i) => expect(v, `ziarno ${ziarno}, ${schemat}, ${i}`).toBeCloseTo(wzor[i]!, 6));
    }

    expect(wrazliwe).toBeGreaterThan(6);
  });
});

import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { drgania, NAJSZERSZA_STREFA, najszerszaStrefa, ocenRezonans, odpowiedz, STREFA_DOMYSLNA, wzgledemOmegi, ZRODLA_STREFY, type Drgania, type IdStrefy } from '../src/index.ts';

function ramaZJednaMasa(): Drgania {
  const rama = uklad({
    typy: [{ EI: 11_869.5 }],
    wezly: [w('A', 3, 0, UTWIERDZENIE), w('B', 3, 3), w('C', 8, 3, WALEK)],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')],
  });

  const wynik = drgania(rama, [{ punkt: { wezel: 'B' }, m: 200 }]);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.drgania;
}

const STREFY: IdStrefy[] = ['zajecia', 'wyklad', 'kolokwium'];

describe('strefa rezonansu: na zajęciach p/ω od 0,75 do 1,25, w wykładzie od 0,8 do 1,2, na kolokwium ω/p od 0,8 do 1,2', () => {
  const rama = ramaZJednaMasa();
  const omega = rama.postacie[0]!.omega;

  it.each([
    [0.74, 'poza strefą', 'poza strefą', 'poza strefą'],
    [0.75, 'w strefie', 'na granicy', 'na granicy'],
    [0.77, 'w strefie', 'na granicy', 'na granicy'],
    [0.82, 'w strefie', 'w strefie', 'na granicy'],
    [0.84, 'w strefie', 'w strefie', 'w strefie'],
    [1, 'w strefie', 'w strefie', 'w strefie'],
    [1.19, 'w strefie', 'w strefie', 'w strefie'],
    [1.225, 'w strefie', 'na granicy', 'w strefie'],
    [1.25, 'w strefie', 'na granicy', 'w strefie'],
    [1.26, 'poza strefą', 'poza strefą', 'poza strefą'],
  ])('p/ω = %f: %s, %s, %s', (stosunek, ...polozenia) => {
    const oceny = STREFY.map((strefa) => ocenRezonans(rama, stosunek * omega, strefa).najblizsza);

    expect(oceny.map((o) => o.polozenie)).toEqual(polozenia);
    expect(oceny[0]!.stosunek).toBeCloseTo(stosunek, 9);
  });

  it('bez wyboru program bierze strefę, od której żadna nie jest szersza', () => {
    expect(wzgledemOmegi(ZRODLA_STREFY[STREFA_DOMYSLNA])).toEqual(NAJSZERSZA_STREFA);
  });

  it('przy jednej masie podany stosunek p/ω daje wzmocnienie 1/|1 − (p/ω)²|', () => {
    for (const stosunek of [0.3, 0.74, 0.9, 1.1, 1.26, 2]) {
      const pRadNaS = stosunek * omega;
      const { najblizsza } = ocenRezonans(rama, pRadNaS);
      const o = odpowiedz(rama, { masa: 0, kierunek: 'x', P: 5, p: pRadNaS });

      expect(o?.wzmocnienie).toBeCloseTo(1 / Math.abs(1 - najblizsza.stosunek ** 2), 4);
    }
  });
});

it('siła w strefie choćby jednego źródła i choćby jednej postaci nigdy nie jest „poza strefą”, którąkolwiek strefę ktoś wybrał', () => {
  const r = losowe(75);

  for (let proba = 0; proba < 2000; proba++) {
    const postacie = Array.from({ length: r.z([1, 2, 5]) }, () => ({ omega: r.miedzy(5, 400), lambda: 1, A: [1] }));
    const zrodlo = ZRODLA_STREFY[r.z(STREFY)];
    const granice = wzgledemOmegi(zrodlo);
    const zagrozona = r.z(postacie);
    const pRadNaS = r.miedzy(granice.od, granice.do) * zagrozona.omega;
    const { najblizsza } = ocenRezonans({ postacie }, pRadNaS, r.z(STREFY));

    expect(najblizsza.polozenie, `${zrodlo.zrodlo}, p = ${pRadNaS}, ω = ${zagrozona.omega}`).not.toBe('poza strefą');
  }
});

it('dopisane źródło strefę poszerza albo zostawia, nigdy jej nie zwęża', () => {
  const r = losowe(125);

  for (let proba = 0; proba < 500; proba++) {
    const zrodla = Array.from({ length: r.z([1, 2, 4]) }, () => ({ od: r.miedzy(0.5, 0.95), do: r.miedzy(1.05, 1.5) }));
    const strefa = najszerszaStrefa(zrodla);
    const poszerzona = najszerszaStrefa([...zrodla, { od: r.miedzy(0.5, 0.95), do: r.miedzy(1.05, 1.5) }]);

    expect(poszerzona.od).toBeLessThanOrEqual(strefa.od);
    expect(poszerzona.do).toBeGreaterThanOrEqual(strefa.do);
  }
});

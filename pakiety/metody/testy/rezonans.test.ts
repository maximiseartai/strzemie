import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { drgania, najszerszaStrefa, ocenRezonans, odpowiedz, ZRODLA_STREFY, type Drgania } from '../src/index.ts';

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

describe('strefa rezonansu: na zajęciach w Poznaniu od 0,75 do 1,25, w wykładzie od 0,8 do 1,2', () => {
  const rama = ramaZJednaMasa();
  const omega = rama.postacie[0]!.omega;

  it.each([
    [0.74, 'poza strefą'],
    [0.75, 'na granicy'],
    [0.77, 'na granicy'],
    [0.81, 'w strefie'],
    [1, 'w strefie'],
    [1.19, 'w strefie'],
    [1.225, 'na granicy'],
    [1.25, 'na granicy'],
    [1.26, 'poza strefą'],
  ])('p/ω = %f: %s', (stosunek, polozenie) => {
    const { najblizsza } = ocenRezonans(rama, stosunek * omega);

    expect(najblizsza.polozenie).toBe(polozenie);
    expect(najblizsza.stosunek).toBeCloseTo(stosunek, 9);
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

it('siła w strefie choćby jednego źródła i choćby jednej postaci nigdy nie jest „poza strefą”', () => {
  const r = losowe(75);

  for (let proba = 0; proba < 2000; proba++) {
    const postacie = Array.from({ length: r.z([1, 2, 5]) }, () => ({ omega: r.miedzy(5, 400), lambda: 1, A: [1] }));
    const zrodlo = r.z(ZRODLA_STREFY);
    const zagrozona = r.z(postacie);
    const pRadNaS = r.miedzy(zrodlo.od, zrodlo.do) * zagrozona.omega;
    const { najblizsza } = ocenRezonans({ postacie }, pRadNaS);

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

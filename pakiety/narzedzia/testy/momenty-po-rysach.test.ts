import { momentyPoLatach } from '@strzemie/edycja/rama-po-rysach';
import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';

describe('momenty po zarysowaniu ramy, 5.4(3)', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('zmiana momentów zostawia każdy węzeł w równowadze, a rama nie zostaje taka sama, rama %i', (ziarno) => {
    const { wynik: { model }, zmiana } = wymagane(momentyPoLatach(losowaRama(ziarno)), 'momenty');

    expect(zmiana.size).toBe(model.prety.length);

    const najwieksza = Math.max(...[...zmiana.values()].flatMap((m) => [Math.abs(m.poczatekKNm), Math.abs(m.koniecKNm)]));

    for (const [nr, wezel] of model.wezly.entries()) {
      if (wezel.podpora) continue;

      const suma = model.prety.reduce((s, p) => {
        const m = wymagane(zmiana.get(p.nr), 'pręt');

        return s + (p.od === nr ? m.poczatekKNm : 0) - (p.do === nr ? m.koniecKNm : 0);
      }, 0);

      expect(Math.abs(suma)).toBeLessThan(1e-6 * najwieksza);
    }

    expect(najwieksza).toBeGreaterThan(1);
  });
});

import { expect, it } from 'vitest';

import { probaModelu, ruchZniszczenia, zbudujModel } from '../src/index.ts';

import { losowyUklad } from './losowe-podpory.ts';

const STOPIEN_DOCIAZENIA = 1.15;

const UKLADOW = 60;

const pekajace = Array.from({ length: UKLADOW }, (_, i) => i + 1).flatMap((ziarno) => {
  const model = zbudujModel(losowyUklad(ziarno));

  const w = probaModelu(model, { materialy: 'srednie' });

  return w.ok ? [{ ziarno, zawala: (mnoznik?: number) => ruchZniszczenia(model, w.proba, mnoznik === undefined ? {} : { mnoznik }) }] : [];
});

it('belka pęka pod najmniejszym obciążeniem, które ją zawala: o stopień mniejsze jeszcze jej nie zawala', () => {
  let dociazonych = 0;

  let niezawalonych = 0;

  for (const { ziarno, zawala } of pekajace) {
    const { mnoznik, zawalona } = zawala();

    const oStopienMniejsze = zawala(mnoznik / STOPIEN_DOCIAZENIA);

    if (!zawalona) {
      niezawalonych++;
      expect(oStopienMniejsze.zawalona, `ziarno ${ziarno}: skoro nie zawala największe, to mniejsze też nie`).toBe(false);
    } else if (!oStopienMniejsze.zawalona) {
      dociazonych++;
      expect(zawala(mnoznik).zawalona, `ziarno ${ziarno}`).toBe(true);
    }
  }

  expect(dociazonych).toBeGreaterThan(3);
  expect(niezawalonych).toBeGreaterThan(0);
});

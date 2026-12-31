import { expect, it } from 'vitest';

import { probaModelu, ruchZniszczenia, zbudujModel } from '../src/index.ts';

import { losowyProjekt } from './losowy-projekt.ts';

it('szeroka podpora przy końcu krótkiej belki nie wyrzuca pęknięcia poza belkę', () => {
  const model = zbudujModel(losowyProjekt(930088, true));

  const w = probaModelu(model, { materialy: 'srednie' });

  if (!w.ok) {
    throw new Error(w.powod);
  }

  for (const { masa, odX, doX } of ruchZniszczenia(model, w.proba).czesci) {
    expect(masa).toBeGreaterThan(0);
    expect(doX).toBeGreaterThan(odX);
  }
});

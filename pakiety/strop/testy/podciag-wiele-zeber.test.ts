import { expect, it } from 'vitest';

import { dobierzStrop, rowneOsie, rzutTeczki, stropHali, teczkaZRzutu, zTeczka, type Teczka } from '../src/index.ts';

import { podciag, poZapisie, stany, strzemionaPodciagu } from './slup-i-stopa-pomoc.ts';

function jedenPodciagWzdluzHaliZOsmiomaZebrami(): Teczka {
  const { rzut, zalozenia } = rzutTeczki(stropHali())!;

  return teczkaZRzutu({ ...rzut, podciagi: 'dlugosc', osiePodciagow: [6.75], osieSlupow: [6.75, 13.5], osieZeber: rowneOsie(20.25, 9) }, zalozenia);
}

it('podciąg z wieloma żebrami dalej da się zapisać, bo najbliższe odcinki łączą się w jeden', () => {
  const t = dobierzStrop(jedenPodciagWzdluzHaliZOsmiomaZebrami(), 'wymiaryIPrety');

  const strefy = strzemionaPodciagu(t);

  expect(strefy.length).toBeLessThanOrEqual(12);
  expect(zTeczka.parse(poZapisie(t))).toEqual(t);

  for (const [i, { odX }] of strefy.slice(1).entries()) {
    expect(odX).toBeCloseTo(strefy[i]!.doX, 9);
  }

  expect(podciag(t).podwieszenie!.status).not.toBe('przekroczone');
  expect(stany(t)).toMatchObject({ podciag: 'policzony', slup: 'policzony', stopa: 'policzony' });
});

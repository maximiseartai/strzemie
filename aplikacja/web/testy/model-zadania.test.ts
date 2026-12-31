import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { drogiModelu, plikModelu, przejdzDrogi } from './symulacja/drogi-modelu.ts';

it('drogi pochodzą z tego modelu, który leży obok', () => {
  const skrot = createHash('sha256').update(plikModelu('Zadania.tla')).digest('hex').slice(0, 16);
  expect(drogiModelu().model, 'Model się zmienił. Uruchom: node .agents/skills/verify-zadania/model/drogi.mjs').toBe(skrot);
});

przejdzDrogi('droga');

przejdzDrogi('uklad');

przejdzDrogi('agent');

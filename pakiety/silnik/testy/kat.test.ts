import { expect, it } from 'vitest';
import { sinCos } from '../src/przekroj/kat.ts';

it('siła dokładnie w bok nie ma śladowej części pionowej', () => {
  expect([0, 90, 180, 270, 360, -90].map(sinCos)).toEqual([[0, 1], [1, 0], [0, -1], [-1, 0], [0, 1], [-1, 0]]);
  expect(sinCos(30)[0]).toBeCloseTo(0.5, 15);
});

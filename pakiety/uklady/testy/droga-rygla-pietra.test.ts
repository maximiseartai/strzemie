import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { describe, it } from 'vitest';
import { swieciTylkoToCoZmieniaRygiel } from './droga-rygla.ts';

describe('droga zginania rygla ramy dwupiętrowej', () => {
  it.each([['dolny', 'DE'], ['górny', 'GH']] as const)('rygiel %s: zmienia się dokładnie to, co świeci', (_, id) => {
    swieciTylkoToCoZmieniaRygiel(zbudujZaczatek('pietra'), id);
  });
});

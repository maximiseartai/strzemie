import { expect, it } from 'vitest';

import { cel } from '../src/cel.ts';
import { nowyDokument } from '../src/nowy.ts';

const PROB = 3;

const POMIJALNE_MS = 5;

function czasProcesoraMs(praca: () => void): number {
  const start = process.cpuUsage();

  praca();

  const { user, system } = process.cpuUsage(start);

  return (user + system) / 1000;
}

it.each(['sciana', 'plyta'] as const)('%s: liczby pokazane obok werdyktu biorą gotowy wynik, a nie liczą dokumentu drugi raz', (rodzaj) => {
  const proby = Array.from({ length: PROB }, () => {
    const dokument = cel(nowyDokument(rodzaj, {}, undefined));

    return { werdyktMs: czasProcesoraMs(() => dokument.rachunek()), liczbyMs: czasProcesoraMs(() => dokument.liczby()) };
  });

  const najkrocej = (ktory: 'werdyktMs' | 'liczbyMs'): number => Math.min(...proby.map((proba) => proba[ktory]));

  expect(najkrocej('liczbyMs')).toBeLessThan(POMIJALNE_MS + najkrocej('werdyktMs') / 2);
});

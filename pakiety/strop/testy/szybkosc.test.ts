/** Czas po jednej zmianie. Limity mierzy `npm run szybkosc`, bo obok innych testów mierzyłyby głównie je. */
import { expect } from 'vitest';
import { limitCzasu, mierz } from '../../silnik/testy/szybkosc.ts';
import { dwaWarianty, policzSily, przelicz, stanElementu, teczkaZRzutu, zalozeniaDomyslne } from '../src/index.ts';
import { wroclaw, zGruboscia } from './pomoc.ts';

/** Najkrótszy czas po zmianie grubości płyty, ms. Każda próba ma inną grubość, więc nic nie jest gotowe. */
function poZmianie(ile: number, zmiana: (grubosc: number) => void): number {
  return Math.min(...Array.from({ length: ile }, (_, i) => {
    const start = performance.now();
    zmiana(100 + i);
    return performance.now() - start;
  }));
}

mierz('siły całej hali 27 × 18 m i stany elementów po zmianie płyty w 8 ms', () => {
  const t = teczkaZRzutu(dwaWarianty({ dlugosc: 27, szerokosc: 18, brzeg: 'slupy' })[0], zalozeniaDomyslne());
  const { sprawdzone } = przelicz(t);
  expect(poZmianie(20, (h) => {
    const nowa = zGruboscia(t, h);
    const sily = policzSily(nowa);
    for (const e of nowa.elementy) stanElementu(nowa, sily, sprawdzone, e.id);
  })).toBeLessThan(limitCzasu(8));
});

mierz('łańcuch pięciu elementów ze wszystkimi sprawdzeniami po zmianie płyty w 60 ms', () => {
  let strop = przelicz(wroclaw());
  expect(poZmianie(8, (h) => { strop = przelicz(zGruboscia(strop.teczka, h), strop); })).toBeLessThan(limitCzasu(60));
});

/** Wątek z próbami: ruch, który liczy się za długo, przerywamy, a następna belka nie czeka na niego. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { nowyProjekt, type Proba } from '@strzemie/silnik';
import type { Badanie } from '../src/stan/liczydlo.ts';
import type { Wiadomosc, Zlecenie } from '../src/stan/zniszczenie.worker.ts';

const watki: Watek[] = [];
class Watek {
  onmessage: ((e: { data: Wiadomosc }) => void) | null = null;

  onerror: (() => void) | null = null;

  zlecenia: Zlecenie[] = [];
  dziala = true;
  constructor() { watki.push(this); }
  postMessage(z: Zlecenie): void { this.zlecenia.push(z); }
  terminate(): void { this.dziala = false; }
  przyslij(data: Wiadomosc): void { this.onmessage?.({ data }); }
}

const proba = { mnoznikGraniczny: 0.5 } as Proba;
beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('Worker', Watek); vi.resetModules(); watki.length = 0; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('po 5 s od próby oddaje ją bez ruchu, uruchamia nowy wątek i nie liczy tej belki drugi raz', async () => {
  const { NAJDLUZEJ_MS, zbadaj } = await import('../src/stan/liczydlo.ts');
  const [cienka, zwykla] = [nowyProjekt(), nowyProjekt()];
  const wyniki: Badanie[] = [];
  zbadaj('belka', cienka, 'srednie', 'gdyPeka', (b) => wyniki.push(b));
  // Kod wątku może się pobierać długo, a to nie jest powód, żeby go zatrzymać.
  vi.advanceTimersByTime(10 * NAJDLUZEJ_MS);
  watki[0]!.przyslij({ co: 'proba', proba, powod: null, koniec: false });
  zbadaj('widokProby', zwykla, 'srednie', 'zawsze', (b) => wyniki.push(b));
  vi.advanceTimersByTime(NAJDLUZEJ_MS - 1);
  expect([wyniki.map((b) => b.ruch), watki.length]).toEqual([[null], 1]);
  vi.advanceTimersByTime(1);
  expect(wyniki.map((b) => [b.proba, b.ruch])).toEqual([[proba, null], [proba, 'przerwany']]);
  expect(watki.map((w) => [w.dziala, w.zlecenia.map((z) => z.projekt)])).toEqual([[false, [cienka]], [true, [zwykla]]]);
  zbadaj('belka', cienka, 'srednie', 'zawsze', (b) => wyniki.push(b));
  expect([wyniki.at(-1)!.ruch, watki[1]!.zlecenia.length]).toEqual(['przerwany', 1]);
});

it('ruch, który zdążył, nie zatrzymuje wątku', async () => {
  const { NAJDLUZEJ_MS, zbadaj } = await import('../src/stan/liczydlo.ts');
  const ruch = { przebieg: {}, siatki: {} } as Extract<Wiadomosc, { co: 'ruch' }>['ruch'];
  const wyniki: Badanie[] = [];
  zbadaj('belka', nowyProjekt(), 'srednie', 'zawsze', (b) => wyniki.push(b));
  watki[0]!.przyslij({ co: 'proba', proba, powod: null, koniec: false });
  watki[0]!.przyslij({ co: 'ruch', ruch, koniec: true });
  vi.advanceTimersByTime(2 * NAJDLUZEJ_MS);
  expect([wyniki.at(-1)!.ruch, watki.map((w) => w.dziala)]).toEqual([ruch, [true]]);
});

it('obliczenie, które się wywróci po próbie, oddaje próbę bez filmu, a następna belka dostaje nowy wątek', async () => {
  const { zbadaj } = await import('../src/stan/liczydlo.ts');
  const [belka, nastepna] = [nowyProjekt(), nowyProjekt()];
  const wyniki: Badanie[] = [];
  zbadaj('belka', belka, 'srednie', 'gdyPeka', (b) => wyniki.push(b));
  watki.at(-1)?.przyslij({ co: 'proba', proba, powod: null, koniec: false });
  watki.at(-1)?.onerror?.();
  zbadaj('belka', nastepna, 'srednie', 'gdyPeka', (b) => wyniki.push(b));

  expect(wyniki).toEqual([{ proba, powod: null, ruch: null }, { proba, powod: null, ruch: 'awaria' }]);
  expect(watki.map((w) => [w.dziala, w.zlecenia.map((z) => z.projekt)])).toEqual([[false, [belka]], [true, [nastepna]]]);
});

it('awaria nie jest odpowiedzią na zawsze: ta sama belka zapytana drugi raz liczy się od nowa, także gdy kod wątku się nie wczytał', async () => {
  const { zbadaj } = await import('../src/stan/liczydlo.ts');
  const belka = nowyProjekt();
  const wyniki: Badanie[] = [];
  const pytaj = (): void => zbadaj('belka', belka, 'srednie', 'gdyPeka', (b) => wyniki.push(b));
  pytaj();
  watki.at(-1)?.onerror?.();
  expect(wyniki).toEqual([{ proba: null, powod: null, ruch: 'awaria' }]);
  pytaj();
  watki.at(-1)?.przyslij({ co: 'proba', proba: { ...proba, mnoznikGraniczny: 2 }, powod: null, koniec: true });
  expect([wyniki.length, wyniki.at(-1)?.proba?.mnoznikGraniczny, watki.length]).toEqual([2, 2, 2]);
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drogiModelu } from './symulacja/drogi-modelu.ts';
import { chwila } from './symulacja/okno-zadania.ts';
import { DwaUklady, zKrokUkladow, zWidacUklady } from './symulacja/dwa-uklady.ts';

const drogi = drogiModelu().drogi.filter((d) => d.zakres === 'dwa uklady');

describe('prowadzący układa to samo zadanie w dwóch oknach: program po każdym kroku jest tam, gdzie model', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); });

  afterEach(async () => {
    await chwila();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('model ma w tym zakresie drogi', () => { expect(drogi.length).toBeGreaterThan(3); });

  it.each(drogi.map((d, nr) => [nr + 1, d.kroki.map((k) => k.krok).join(' '), d] as const))('droga %i: %s', async (_nr, _kroki, { poczatek, kroki }) => {
    let widac = zWidacUklady.parse(poczatek);
    const uklady = await DwaUklady.zacznij();
    expect(uklady.widac()).toEqual(widac);

    for (const [nr, surowy] of kroki.entries()) {
      const krok = zKrokUkladow.parse(surowy);
      widac = zWidacUklady.parse({ ...widac, ...surowy.zmiana });
      await uklady.zrob(krok);
      expect(uklady.widac(), `krok ${nr + 1}: ${JSON.stringify(krok)}`).toEqual(widac);
    }

    await uklady.zakoncz();
  });
});

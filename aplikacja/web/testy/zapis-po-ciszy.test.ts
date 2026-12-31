import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { zapisPoCiszy } from '../src/stan/zapis-po-ciszy.ts';

const CISZA_MS = 500;

describe('zapis po ciszy', () => {
  const okno = new EventTarget();
  const zapisane: string[] = [];

  const zamknijOkno = (): void => void okno.dispatchEvent(new Event('pagehide'));

  beforeEach(() => {
    zapisane.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('window', okno);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('seria zmian daje jeden zapis ostatniej, dopiero po przerwie', () => {
    const { zaplanuj } = zapisPoCiszy<string>((w) => zapisane.push(w), CISZA_MS);

    for (const w of ['a', 'b', 'c']) {
      zaplanuj(w);
      vi.advanceTimersByTime(CISZA_MS - 1);
    }

    expect(zapisane).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(zapisane).toEqual(['c']);
  });

  it('zamknięcie okna przed końcem przerwy nie gubi ostatniej zmiany i nie zapisuje jej dwa razy', () => {
    const { zaplanuj } = zapisPoCiszy<string>((w) => zapisane.push(w), CISZA_MS);
    zaplanuj('ostatnia');
    zamknijOkno();
    expect(zapisane).toEqual(['ostatnia']);
    vi.advanceTimersByTime(2 * CISZA_MS);
    zamknijOkno();
    expect(zapisane).toEqual(['ostatnia']);
  });

  it('bez zmiany zamknięcie okna niczego nie zapisuje', () => {
    zapisPoCiszy<string>((w) => zapisane.push(w), CISZA_MS);
    zamknijOkno();
    expect(zapisane).toEqual([]);
  });
});

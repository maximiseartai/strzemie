import { zPolaJson } from '@strzemie/edycja/json';
import { BladNarzedzia, KOMUNIKATY, niepewna, type Odpowiedz, type Okno, type WynikNarzedzia } from '@strzemie/narzedzia';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { wykonawcaWWatku } from '../src/agent/wykonawca-w-watku.ts';

const DLUZEJ_NIZ_WOLNO_MS = 120_000;

const NA_START_WATKU = { timeout: 12_000 };

const BEZ_ARGUMENTOW = zPolaJson.parse({});

const powody = (odpowiedzi: readonly PromiseSettledResult<WynikNarzedzia>[]): (Error | null)[] => odpowiedzi.map((o) => (o.status === 'rejected' && o.reason instanceof Error ? o.reason : null));

const agent = (kto: string) => ({ kto, przerwij: new AbortController().signal });

function oknoPuszczaneRecznie() {
  const pytania: { kto: string; odpowiedz: (o: Odpowiedz) => void }[] = [];
  const okno: Okno = { wykonaj: (_, { kto }) => new Promise((odpowiedz) => { pytania.push({ kto, odpowiedz }); }) };

  return { okno, pytania };
}

afterEach(() => vi.useRealTimers());

describe('polecenia agentów w osobnym wątku', () => {
  it('każdy agent dostaje odpowiedź na swoje polecenie, a nie na cudze', async () => {
    const wykonawca = wykonawcaWWatku(oknoPuszczaneRecznie().okno);
    const nazwy = ['pierwsze', 'drugie', 'trzecie'];
    const odpowiedzi = await Promise.allSettled(nazwy.map((nazwa) => wykonawca.wykonaj(nazwa, BEZ_ARGUMENTOW, agent(nazwa))));
    wykonawca.zamknij();

    expect(powody(odpowiedzi).map((powod, i) => powod?.message.includes(nazwy[i] ?? '?'))).toEqual([true, true, true]);
  });

  it('po przekroczeniu czasu każdy czekający dostaje odpowiedź, a następne polecenie nowy wątek', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { okno, pytania } = oknoPuszczaneRecznie();
    const wykonawca = wykonawcaWWatku(okno);
    const czekaja = ['a', 'b'].map((kto) => wykonawca.wykonaj('stan', BEZ_ARGUMENTOW, agent(kto)));
    const zakonczone = Promise.allSettled(czekaja);
    await vi.waitFor(() => expect(pytania.map(({ kto }) => kto)).toEqual(['a', 'b']), NA_START_WATKU);
    vi.advanceTimersByTime(DLUZEJ_NIZ_WOLNO_MS);

    expect(powody(await zakonczone).map((powod) => powod instanceof BladNarzedzia)).toEqual([true, true]);

    for (const { odpowiedz } of pytania) odpowiedz(niepewna(KOMUNIKATY.nieOdpowiada));
    await expect(wykonawca.wykonaj('nastepne', BEZ_ARGUMENTOW, agent('a'))).rejects.toThrow('nastepne');
    wykonawca.zamknij();
  });

  it('zamknięcie programu oddaje odpowiedź temu, kto czeka', async () => {
    const { okno, pytania } = oknoPuszczaneRecznie();
    const wykonawca = wykonawcaWWatku(okno);
    const zakonczone = Promise.allSettled([wykonawca.wykonaj('stan', BEZ_ARGUMENTOW, agent('a'))]);
    await vi.waitFor(() => expect(pytania).toHaveLength(1), NA_START_WATKU);
    wykonawca.zamknij();

    expect(powody(await zakonczone).map((powod) => powod?.message)).toEqual([expect.stringContaining('zamyka')]);
  });
});

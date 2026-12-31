import { assert, describe, expect, it } from 'vitest';
import { decydujacy, type Projekt, type Sprawdzenie } from '@strzemie/silnik';
import { jednaLiczba, nowaTeczka, policzSily, sprawdzElement, stanElementu, stropHali, zPodloga, type Teczka } from '@strzemie/strop';
import { belkaPrzyGranicy } from '../../silnik/testy/belka-przy-granicy.ts';
import { rozmowa } from './pomoc.ts';

const ID = 'b';

const BELEK = 120;

const jednaBelka = (projekt: Projekt): Teczka => ({ ...nowaTeczka(), elementy: [{ id: ID, rodzaj: 'belka', projekt }] });

function naStropie(t: Teczka, id: string) {
  const sily = policzSily(t);
  const w = sprawdzElement(t, sily, id);
  assert(w);

  const sprawdzenia = w.wersje.flatMap(({ wynik }): readonly Sprawdzenie[] => {
    if (!wynik?.ok) return [];

    return 'analiza' in wynik ? wynik.analiza.sprawdzenia : wynik.wynik.sprawdzenia;
  });

  return { sprawdzenia, stan: stanElementu(t, sily, new Map([[id, w]]), id).stan };
}

const przekroczone = (sprawdzenia: readonly Sprawdzenie[]): string[] => sprawdzenia.flatMap((s) => (s.status === 'przekroczone' ? [s.id] : []));

describe('werdykt nie zależy od tego, który warunek decyduje', () => {
  it(`na ${BELEK} losowych belkach strop i agent mówią „nie spełnia” dokładnie wtedy, gdy którykolwiek warunek przekracza granicę`, async () => {
    const ile = { dobrych: 0, tylkoNieRosnace: 0 };

    for (let ziarno = 1; ziarno <= BELEK; ziarno++) {
      const t = jednaBelka(belkaPrzyGranicy(ziarno));
      const { sprawdzenia, stan } = naStropie(t, ID);
      const zle = przekroczone(sprawdzenia);
      const { werdykt } = await rozmowa(t).wolaj('stan');

      expect(stan === 'przekroczony', `belka ${ziarno}: ${zle.join(', ')}`).toBe(zle.length > 0);
      expect(werdykt.spelnione, `belka ${ziarno}: ${zle.join(', ')}`).toBe(zle.length === 0);
      expect(new Set(werdykt.przekroczone.map((q) => q.zrodlo.split('/').at(-1)))).toEqual(new Set(zle));
      expect((decydujacy(sprawdzenia)?.wytezenie ?? 0) > 1).toBe(zle.length > 0);
      ile.dobrych += zle.length === 0 ? 1 : 0;
      ile.tylkoNieRosnace += zle.length > 0 && sprawdzenia.every((s) => s.status !== 'przekroczone' || !s.rosnieZObciazeniem) ? 1 : 0;
    }

    expect(ile.dobrych).toBeGreaterThan(15);
    expect(ile.tylkoNieRosnace).toBeGreaterThan(40);
  });

  it('strop z płytą, belkami, słupem i stopą pod pięcioma ciężarami podłogi: każdy element ma stan zgodny ze swoimi warunkami', () => {
    const stany = [0.5, 2, 5, 10, 20].flatMap((podloga) => {
      const t = zPodloga(stropHali(), { warstwy: jednaLiczba(podloga) });
      assert(t);

      return t.elementy.map((e) => naStropie(t, e.id));
    });

    expect(new Set(stany.map((s) => s.stan))).toEqual(new Set(['policzony', 'przekroczony']));

    for (const { sprawdzenia, stan } of stany) expect(stan === 'przekroczony', przekroczone(sprawdzenia).join(', ')).toBe(przekroczone(sprawdzenia).length > 0);
  });
});

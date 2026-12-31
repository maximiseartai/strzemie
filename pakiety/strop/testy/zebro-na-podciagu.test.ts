import { describe, expect, it } from 'vitest';

import { dobierzStrop, type Teczka } from '../src/index.ts';

import { wroclaw } from './pomoc.ts';
import { dobranyWroclaw, podciag, strzemionaPodciagu } from './slup-i-stopa-pomoc.ts';

const REAKCJA_ZEBRA_KN = 1.35 * 80.84 + 1.5 * 129.24;

const ODCINEK_PRZY_ZEBRZE_MM = 2 * Math.min(125 + 650 / 3, 650 / 2);

const F_YWD_MPA = 500 / 1.15;

const PIERWSZE_ZEBRO_X = 2.25;

const ZEBRA_MIEDZY_SLUPAMI_X = [PIERWSZE_ZEBRO_X, 4.5, 9, 11.25];

const przesunZebro = (t: Teczka, x: number): Teczka => ({ ...t, polaczenia: t.polaczenia.map((p) => (p.do.x === PIERWSZE_ZEBRO_X ? { ...p, do: { ...p.do, x } } : p)) });

const przyZebrach = (t: Teczka) => strzemionaPodciagu(t).filter((s) => s.id.startsWith('zebro-'));

describe('żebro dochodzi do podciągu z boku, 9.2.5', () => {
  it('strzemiona podnoszą całą reakcję, a żebro nad słupem oddaje ją wprost jemu', () => {
    const { projekt, podwieszenie } = podciag(wroclaw());

    const odDolu = projekt.obciazenia.flatMap((o) => (o.rodzaj === 'sila' && o.poziom === 'dolna_polka' ? [o.x] : []));

    expect([...new Set(odDolu)]).toEqual(ZEBRA_MIEDZY_SLUPAMI_X);

    const samoPodwieszenieCm2NaM = ((REAKCJA_ZEBRA_KN * 1e3) / ODCINEK_PRZY_ZEBRZE_MM / F_YWD_MPA) * 10;

    expect(samoPodwieszenieCm2NaM).toBeCloseTo(10.72, 1);
    expect(podwieszenie!.wartosc, 'dochodzi część, którą zajmuje ścinanie').toBeGreaterThan(samoPodwieszenieCm2NaM);
    expect(podwieszenie, '⌀8 co 150 mm to 6,7 cm²/m').toMatchObject({ status: 'przekroczone', granica: expect.closeTo(6.7, 1) });
  });

  it('dobór zagęszcza strzemiona tylko przy żebrach, a drugi raz nic już nie zmienia', () => {
    const t = dobranyWroclaw();

    const { projekt, podwieszenie } = podciag(t);

    const strefy = strzemionaPodciagu(t);

    expect(przyZebrach(t).map((s) => [s.odX, s.doX])).toEqual(ZEBRA_MIEDZY_SLUPAMI_X.map((x) => [expect.closeTo(x - 0.35, 9), expect.closeTo(x + 0.35, 9)]));
    expect([strefy[0]!.odX, strefy.at(-1)!.doX]).toEqual([0, projekt.belka.dlugosc]);

    for (const [i, { odX }] of strefy.slice(1).entries()) {
      expect(odX, 'odcinki się stykają').toBeCloseTo(strefy[i]!.doX, 9);
    }

    expect(podwieszenie!.status).not.toBe('przekroczone');
    expect(strzemionaPodciagu(dobierzStrop(t, 'prety'))).toEqual(strefy);
  });

  it('żebro tuż przy podporze: odcinek zaczyna się na początku belki i po następnym doborze nie zostaje po nim dziura', () => {
    const t = dobierzStrop(przesunZebro(wroclaw(), 0.2), 'prety');

    expect(strzemionaPodciagu(t)[0]).toMatchObject({ id: 'zebro-1', odX: 0 });

    const strefy = strzemionaPodciagu(dobierzStrop({ ...t, polaczenia: wroclaw().polaczenia }, 'prety'));

    expect([strefy[0]!.id, strefy[0]!.odX, strefy.at(-1)!.doX]).toEqual(['s-1', 0, 13.5]);
  });

  it('po przesunięciu żebra zagęszczenie idzie za nim, a po poprzednim nie zostaje ślad', () => {
    const t = dobierzStrop(przesunZebro(dobranyWroclaw(), 1.5), 'prety');

    expect(przyZebrach(t).map((s) => (s.odX + s.doX) / 2)).toEqual([1.5, 4.5, 9, 11.25].map((x) => expect.closeTo(x, 9)));
  });
});

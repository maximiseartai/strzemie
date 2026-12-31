import { globSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { Pomiar } from '../../pakiety/silnik/testy/szybkosc.ts';
import { zmierzNaPrzemian } from '../szybkosc/na-przemian.ts';
import { DOKLADANE_RUNDY, dozwoloneWyjatki, NAJWIECEJ_RUND, PIERWSZE_RUNDY, rozstrzygnij, type Wyrok } from '../szybkosc/rozstrzygnij.ts';

const KORZEN = join(import.meta.dirname, '../..');

function losowe(ziarno: number): () => number {
  let stan = ziarno;

  return () => {
    stan = (stan * 48_271) % 2_147_483_647;

    return stan / 2_147_483_647;
  };
}

function wyrokPoRundach(runda: () => number): Wyrok {
  const spowolnienia = Array.from({ length: PIERWSZE_RUNDY }, runda);

  while (rozstrzygnij(spowolnienia) === 'za duży szum' && spowolnienia.length < NAJWIECEJ_RUND) {
    spowolnienia.push(...Array.from({ length: DOKLADANE_RUNDY }, runda));
  }

  return rozstrzygnij(spowolnienia);
}

function wyroki(spowolnienie: number, szum: number, ile = 2000): Map<Wyrok, number> {
  const los = losowe(20_261_231);

  const zSzumem = () => {
    const normalny = Math.sqrt(-2 * Math.log(los())) * Math.cos(2 * Math.PI * los());

    const odstaje = los() < 0.05 ? 0.4 * (los() - 0.5) : 0;

    return (1 + spowolnienie) * (1 + szum * normalny + odstaje) - 1;
  };

  const licznik = new Map<Wyrok, number>();

  for (let i = 0; i < ile; i++) {
    const wyrok = wyrokPoRundach(zSzumem);

    licznik.set(wyrok, (licznik.get(wyrok) ?? 0) + 1);
  }

  return licznik;
}

function zajmij(ms: number): void {
  const start = process.threadCpuUsage().user;

  while (process.threadCpuUsage().user - start < 1000 * ms) {
    Math.cbrt(start);
  }
}

describe('wyrok z rund', () => {
  it.each([
    [11, -1],
    [12, 0],
    [16, 1],
    [40, 8],
    [100, 32],
  ])('przy %i rundach wolno mieć %i wyjątków', (rund, wyjatkow) => {
    expect(dozwoloneWyjatki(rund)).toBe(wyjatkow);
  });

  it('ta sama wersja przechodzi zawsze, także gdy co dwudziesta runda odstaje', () => {
    expect(wyroki(0, 0.06)).toEqual(new Map([['w normie', 2000]]));
  });

  it('ta sama wersja przechodzi zawsze także na bardzo zajętym komputerze, gdy odstaje co dziesiąta runda', () => {
    expect(wyroki(0, 0.08)).toEqual(new Map([['w normie', 2000]]));
  });

  it('spowolnienie o 20% wychodzi zawsze', () => {
    expect(wyroki(0.2, 0.06)).toEqual(new Map([['wolniejszy', 2000]]));
  });

  it('gdy szum jest większy od różnicy, wynikiem jest szum, a nie zgoda', () => {
    expect(wyroki(0.1, 0.3).get('za duży szum')).toBeGreaterThan(1900);
  });
});

describe('pomiar na przemian', () => {
  it('obie wersje dostają te same numery, na zmianę od innej strony, a pierwsze spotkanie przypadku się nie liczy', () => {
    const slad: string[] = [];

    const wersja = (nazwa: string) => {
      const znane = new Set<number>();

      return {
        sztucznieWolniejszaOCzesc: 0,
        praca: {
          praca: (nr: number) => {
            slad.push(`${nazwa}${nr}`);
            zajmij(znane.has(nr % 5) ? 3 : 30);
            znane.add(nr % 5);
          },
        },
      };
    };

    const { spowolnienie, najkrotszeKandydata } = zmierzNaPrzemian(wersja('main '), wersja('kandydat '), 5, false);

    expect(slad.slice(-4).map((wpis) => wpis.split(' ')[0])).toEqual(['main', 'kandydat', 'kandydat', 'main']);
    expect(slad.flatMap((wpis) => (wpis.startsWith('main') ? [wpis.slice(5)] : []))).toEqual(slad.flatMap((wpis) => (wpis.startsWith('kandydat') ? [wpis.slice(9)] : [])));
    expect(Math.abs(spowolnienie)).toBeLessThan(0.2);
    expect(najkrotszeKandydata).toHaveLength(5);
    expect(Math.max(...najkrotszeKandydata.map(([, ms]) => ms))).toBeLessThan(15);
  });

  it('sztuczne spowolnienie o połowę widać jako około połowę', () => {
    const praca = {
      praca: () => {
        zajmij(2);
      },
    };

    const { spowolnienie } = zmierzNaPrzemian({ praca, sztucznieWolniejszaOCzesc: 0 }, { praca, sztucznieWolniejszaOCzesc: 0.5 }, 1, true);

    expect(spowolnienie).toBeGreaterThan(0.35);
    expect(spowolnienie).toBeLessThan(0.65);
  });
});

describe('pomiary pakietów', async () => {
  const pomiary = (
    await Promise.all(
      globSync('pakiety/*/testy/pomiary.ts', { cwd: KORZEN }).map(async (plik) => {
        const { POMIARY }: { readonly POMIARY: readonly Pomiar[] } = await import(join(KORZEN, plik));

        return POMIARY;
      }),
    )
  ).flat();

  it('mają różne nazwy, bo po nazwie szuka się ich na main', () => {
    expect(new Set(pomiary.map(({ nazwa }) => nazwa)).size).toBe(pomiary.length);
    expect(pomiary.length).toBeGreaterThanOrEqual(26);
  });

  it.each(pomiary)('$nazwa: liczy się bez błędu w każdym przypadku', ({ przygotuj, przypadki = 1, grupy = 1 }) => {
    for (let grupa = 0; grupa < grupy; grupa++) {
      const { przed, praca } = przygotuj(grupa);

      for (let nr = 0; nr <= przypadki; nr++) {
        przed?.(nr);
        praca(nr);
      }
    }
  });
});

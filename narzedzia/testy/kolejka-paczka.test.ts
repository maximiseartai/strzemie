import { describe, expect, it } from 'vitest';

import { idzieSama, NAJWIECEJ_W_PACZCE, przetworzPaczke, wybierzPaczke, type Zmiana } from '../kolejka/paczka.ts';

function zmiana(galaz: string, ...pliki: readonly string[]): Zmiana {
  return { galaz, sha: `sha-${galaz}`, pliki: pliki.length === 0 ? ['aplikacja/web/src/a.ts'] : pliki };
}

function losowe(ziarno: number): () => number {
  let stan = ziarno;

  return () => {
    stan = (stan * 48_271) % 2_147_483_647;

    return stan / 2_147_483_647;
  };
}

describe('wybór paczki', () => {
  const SILNIK = zmiana('silnik', 'pakiety/silnik/src/model.ts', 'aplikacja/web/src/a.ts');

  it('bierze najwyżej trzy zmiany po kolei', () => {
    const cztery = ['a', 'b', 'c', 'd'].map((galaz) => zmiana(galaz));

    expect(wybierzPaczke(cztery)).toEqual(cztery.slice(0, 3));
  });

  it('silnik, układy i sama bramka zawsze idą same, a dług lintu się nie liczy', () => {
    expect(wybierzPaczke([SILNIK, zmiana('a')])).toEqual([SILNIK]);
    expect(wybierzPaczke([zmiana('a'), SILNIK, zmiana('b')]).map(({ galaz }) => galaz)).toEqual(['a', 'b']);
    expect(idzieSama(zmiana('u', 'pakiety/uklady/src/rama.ts'))).toBe(true);
    expect(idzieSama(zmiana('n', 'narzedzia/bramka/bramka.ts'))).toBe(true);
    expect(idzieSama(zmiana('d', 'narzedzia/lint/dlug.json', 'aplikacja/web/src/a.ts'))).toBe(false);
  });

  it('z pustej kolejki nie bierze nic', () => {
    expect(wybierzPaczke([])).toEqual([]);
  });
});

describe('symulacja z ziarnem: 500 losowych kolejek z błędami, konfliktami i parami, które psują się dopiero razem', () => {
  it.each(Array.from({ length: 5 }, (_, i) => i + 1))('ziarno %i', async (ziarno) => {
    const los = losowe(ziarno * 7919);

    for (let nr = 0; nr < 100; nr++) {
      const wszystkie = Array.from({ length: 1 + Math.floor(los() * 9) }, (_, i) => zmiana(`g${i}`, los() < 0.2 ? 'pakiety/silnik/src/x.ts' : 'aplikacja/web/src/x.ts'));

      const popsute = new Set(wszystkie.flatMap(({ galaz }) => (los() < 0.25 ? [galaz] : [])));

      const sporne = new Set(wszystkie.flatMap(({ galaz }) => (los() < 0.1 ? [galaz] : [])));

      const zlaPara = los() < 0.3 ? ['g0', 'g1'] : [];

      const naMain: string[] = [];

      const odbite: string[] = [];

      const zdane = new Set<string>();

      const drzewa = new Map<string, readonly string[]>([['main', []]]);

      let main = 'main';

      let kolejka: readonly Zmiana[] = wszystkie;

      while (kolejka.length > 0) {
        const paczka = wybierzPaczke(kolejka);

        let prob = 0;

        expect(paczka.length).toBeGreaterThan(0);
        expect(paczka.length).toBeLessThanOrEqual(paczka.some(idzieSama) ? 1 : NAJWIECEJ_W_PACZCE);

        main = await przetworzPaczke(main, paczka, {
          zbuduj: (naCzym, zmiany) => {
            const pasuja = zmiany.filter(({ galaz }) => !sporne.has(galaz));

            const tresc = [...(drzewa.get(naCzym) ?? []), ...pasuja.map(({ galaz }) => galaz)];

            const sha = tresc.length === 0 ? 'main' : tresc.join('+');

            drzewa.set(sha, tresc);

            return Promise.resolve({ sha, zmiany: pasuja, niePasuja: zmiany.flatMap((z) => (sporne.has(z.galaz) ? [{ zmiana: z, powod: 'konflikt' }] : [])) });
          },
          sprawdz: (sha) => {
            const tresc = drzewa.get(sha) ?? [];

            const przeszla = !tresc.some((galaz) => popsute.has(galaz)) && !(zlaPara.length > 0 && zlaPara.every((galaz) => tresc.includes(galaz)));

            prob += 1;

            if (przeszla) {
              zdane.add(sha);
            }

            return Promise.resolve({ przeszla, powody: przeszla ? [] : ['test'] });
          },
          wyladuj: ({ sha, zmiany }) => {
            expect(zdane).toContain(sha);
            naMain.push(...zmiany.map(({ galaz }) => galaz));

            return Promise.resolve();
          },
          odbij: ({ galaz }) => {
            odbite.push(galaz);

            return Promise.resolve();
          },
        });

        expect(drzewa.get(main)).toEqual(naMain);
        expect(prob).toBeLessThanOrEqual(2 * NAJWIECEJ_W_PACZCE - 1);
        kolejka = kolejka.filter((z) => !paczka.includes(z));
      }

      const winni = wszystkie.flatMap(({ galaz }) => (popsute.has(galaz) || sporne.has(galaz) ? [galaz] : []));

      const drugaZPary = zlaPara.length > 0 && !zlaPara.some((galaz) => winni.includes(galaz)) && zlaPara.every((galaz) => wszystkie.some((z) => z.galaz === galaz)) ? 1 : 0;

      expect([...naMain, ...odbite].toSorted()).toEqual(wszystkie.map(({ galaz }) => galaz).toSorted());
      expect(odbite).toHaveLength(winni.length + drugaZPary);
      expect(odbite).toEqual(expect.arrayContaining(winni));
    }
  });
});

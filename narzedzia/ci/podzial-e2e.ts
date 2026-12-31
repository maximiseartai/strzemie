export interface TestE2e {
  readonly projekt: string;
  readonly nazwa: string;
}

export type CzasyE2e = Readonly<Record<string, Readonly<Record<string, number>>>>;

interface TestZCzasem extends TestE2e {
  readonly kolejnosc: number;
  readonly czasS: number;
}

export const PRZEGLADAREK_NARAZ = 2;

export const PROJEKTY_E2E: readonly string[] = ['chromium', 'maly-laptop'];

const ROZRUCH_POMINIETEGO_TESTU_S = 0.3;

export function mediana(wartosci: readonly number[]): number {
  const posortowane = wartosci.toSorted((a, b) => a - b);

  return posortowane[Math.floor(posortowane.length / 2)] ?? 0;
}

function zCzasem(testy: readonly TestE2e[], czasy: CzasyE2e): TestZCzasem[] {
  const typowe = new Map(Object.entries(czasy).map(([projekt, znane]) => [projekt, mediana(Object.values(znane).filter((czasS) => czasS > 0))]));

  return testy.map((test, kolejnosc) => ({
    ...test,
    kolejnosc,
    czasS: Math.max(ROZRUCH_POMINIETEGO_TESTU_S, czasy[test.projekt]?.[test.nazwa] ?? typowe.get(test.projekt) ?? 0),
  }));
}

export function czasCzesci(czasyPoKoleiS: readonly number[]): number {
  const zajeteDo = Array.from({ length: PRZEGLADAREK_NARAZ }, () => 0);

  for (const czasS of czasyPoKoleiS) {
    const najwczesniej = zajeteDo.indexOf(Math.min(...zajeteDo));

    zajeteDo[najwczesniej] = (zajeteDo[najwczesniej] ?? 0) + czasS;
  }

  return Math.max(...zajeteDo);
}

function poKolei(testy: readonly TestZCzasem[]): TestZCzasem[] {
  return testy.toSorted((a, b) => a.kolejnosc - b.kolejnosc);
}

export function podzielE2e(testy: readonly TestE2e[], czasy: CzasyE2e, ileCzesci: number): TestE2e[][] {
  const czesci = Array.from({ length: ileCzesci }, (): TestZCzasem[] => []);

  const odNajdluzszego = zCzasem(testy, czasy).toSorted((a, b) => b.czasS - a.czasS || a.kolejnosc - b.kolejnosc);

  for (const test of odNajdluzszego) {
    const poDodaniu = czesci.map((czesc) => {
      const razem = [...czesc, test];

      return { koniecS: czasCzesci(poKolei(razem).map(({ czasS }) => czasS)), sumaS: razem.reduce((suma, { czasS }) => suma + czasS, 0), ile: razem.length };
    });

    const [najlepsza] = [...poDodaniu.keys()].toSorted((a, b) => {
      const [x, y] = [poDodaniu[a], poDodaniu[b]];

      return x === undefined || y === undefined ? 0 : x.koniecS - y.koniecS || x.sumaS - y.sumaS || x.ile - y.ile || a - b;
    });

    czesci[najlepsza ?? 0]?.push(test);
  }

  return czesci.map((czesc) => poKolei(czesc).map(({ projekt, nazwa }) => ({ projekt, nazwa })));
}

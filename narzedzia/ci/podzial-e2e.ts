import { podziel, zCzasem, type Czasy } from './podzial.ts';

export interface TestE2e {
  readonly projekt: string;
  readonly nazwa: string;
}

export type CzasyE2e = Readonly<Record<string, Czasy>>;

export const PRZEGLADAREK_NARAZ = 2;

export const PROJEKTY_E2E: readonly string[] = ['chromium', 'maly-laptop'];

const ROZRUCH_POMINIETEGO_TESTU_S = 0.3;

export function podzielE2e(testy: readonly TestE2e[], czasy: CzasyE2e, ileCzesci: number): TestE2e[][] {
  const klucz = ({ projekt, nazwa }: TestE2e): string => `[${projekt}] › ${nazwa}`;

  const wedlugKlucza = new Map(testy.map((test) => [klucz(test), test]));

  const prace = testy.flatMap((test) => zCzasem([test.nazwa], czasy[test.projekt] ?? {}, ROZRUCH_POMINIETEGO_TESTU_S).map(({ czasS }) => ({ nazwa: klucz(test), czasS })));

  return podziel(prace, ileCzesci, PRZEGLADAREK_NARAZ).map((czesc) => czesc.flatMap((nazwa) => wedlugKlucza.get(nazwa) ?? []));
}

export const PLIK_PLANU = '.github/proba.json';

export const PLIK_WYNIKU = 'wynik-proby.json';

export interface PlanProby {
  readonly test: string;
  readonly projekt: string;
  readonly testow: number;
  readonly powtorzen: readonly number[];
}

export interface JednaProba {
  readonly nazwa: string;
  readonly wynik: 'przeszła' | 'padła' | 'pominięta';
  readonly bledy: readonly string[];
  readonly zdarzenia: string;
}

export interface WynikMaszyny {
  readonly nr: number;
  readonly proby: readonly JednaProba[];
}

export interface Podsumowanie {
  readonly przeszlo: number;
  readonly razem: number;
  readonly pewne: boolean;
  readonly wiersze: readonly string[];
}

const NAJWYZEJ_POKAZANYCH_PORAZEK = 3;

export function rozdziel(ile: number, najwiecejMaszyn: number): number[] {
  const maszyn = Math.min(ile, najwiecejMaszyn);

  return Array.from({ length: maszyn }, (_, i) => Math.floor(ile / maszyn) + (i < ile % maszyn ? 1 : 0));
}

export function podsumuj({ test, projekt, testow, powtorzen }: PlanProby, maszyny: readonly WynikMaszyny[]): Podsumowanie {
  const proby = maszyny.flatMap((maszyna) => maszyna.proby.map((proba) => ({ ...proba, nr: maszyna.nr })));

  const przeszlo = proby.filter(({ wynik }) => wynik === 'przeszła').length;

  const porazki = proby.filter(({ wynik }) => wynik === 'padła');

  const pominiete = proby.length - przeszlo - porazki.length;

  const brakuje = powtorzen.flatMap((ile, i) => {
    const jest = maszyny.find(({ nr }) => nr === i + 1)?.proby.length ?? 0;

    return jest === ile * testow ? [] : [`Maszyna ${i + 1} oddała ${jest} prób z ${ile * testow}, więc wynik jest niepełny.`];
  });

  const przyczyny = Map.groupBy(porazki, ({ bledy }) => bledy[0]?.split('\n')[0] ?? 'bez opisu');

  return {
    przeszlo,
    razem: przeszlo + porazki.length,
    pewne: brakuje.length === 0 && pominiete === 0 && proby.length > 0,
    wiersze: [
      `${test} [${projekt}]: przeszło ${przeszlo} z ${przeszlo + porazki.length}.`,
      ...(pominiete > 0 ? [`Pominięte ${pominiete}: ten test nie biegnie w projekcie ${projekt}.`] : []),
      ...brakuje,
      ...[...przyczyny].map(([przyczyna, lista]) => `  ${lista.length} × ${przyczyna}`),
      ...porazki
        .slice(0, NAJWYZEJ_POKAZANYCH_PORAZEK)
        .flatMap(({ nazwa, nr, bledy, zdarzenia }) => ['', `Porażka na maszynie ${nr}: ${nazwa}`, ...bledy, 'Zdarzenia, licząc od końca testu:', zdarzenia]),
      ...(porazki.length > NAJWYZEJ_POKAZANYCH_PORAZEK ? ['', `Pozostałe ${porazki.length - NAJWYZEJ_POKAZANYCH_PORAZEK} porażki są w pobranych wynikach.`] : []),
    ],
  };
}

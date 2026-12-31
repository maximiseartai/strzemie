import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { Liczba, Wybor, type ZrodloLiczby } from '../liczba.ts';
import { betonZBadan, type Beton, type Stal } from '../materialy.ts';
import type { Model } from '../model.ts';
import type { Parametry, Projekt } from '../schemat.ts';
import type { Krok, Sytuacja } from '../wyniki.ts';

const TABLICA_BETONU = { norma: 'EC2-1-1:2008', punkt: 'tabl. 3.1' } as const;

const WYJATKOWE = { norma: 'EC2-1-1:2008', punkt: '2.4.2.4(1), tabl. 2.1N' } as const;

const ZALACZNIK_STALI = { norma: 'EC2-1-1:2008', punkt: 'zał. C', jednostka: 'MPa' } as const;

export function zeSladu(slad: readonly Krok[], symbol: string): Liczba {
  const krok = slad.find((k) => k.symbol === symbol);

  if (!krok) throw new Error(`W śladzie nie ma jeszcze kroku ${symbol}.`);

  return Liczba.zKroku(krok);
}

interface ZParametrami {
  readonly projekt: { readonly parametry: Pick<Parametry, 'gammaS'> & Partial<Pick<Parametry, 'gammaC'>> };
  readonly sytuacja?: Sytuacja;
}

export function gamma({ projekt, sytuacja }: ZParametrami, ktora: 'gammaC' | 'gammaS'): Liczba {
  const zPola = Liczba.dane(projekt).parametry[ktora];

  if (!zPola) throw new Error(`Projekt nie ma współczynnika ${ktora}.`);

  return sytuacja === 'wyjatkowa' ? Liczba.zNormy(zPola.wartosc, WYJATKOWE) : zPola;
}

type NiezaleznaOdKruszywa = (beton: Omit<Beton, 'Ecm'>) => number;

export function zBetonu({ projekt, beton, beton28 }: Pick<Model, 'projekt' | 'beton' | 'beton28'>, nazwa: string, wlasnosc: NiezaleznaOdKruszywa, jednostka: string): Liczba {
  const wartosc = wlasnosc(beton);
  const { materialy, srodowisko } = Liczba.dane(projekt);
  const zTablicy = (...z: readonly ZrodloLiczby[]): Liczba => Liczba.zNormy(wartosc, { ...TABLICA_BETONU, jednostka }, ...z);
  const policzona = (z: readonly ZrodloLiczby[]): Liczba => Liczba.zRachunku(nazwa, wartosc, jednostka, z);

  if (materialy.betonZBadan) {
    const badania = coZmienia(projekt, liczbyW(materialy.betonZBadan), (p) => [wlasnosc(betonZBadan(p.materialy.betonZBadan!))]).flat();

    return badania.length > 0 ? policzona(badania) : zTablicy();
  }

  const klasa = Wybor.zPola(materialy, 'beton');

  if (wartosc === wlasnosc(beton28)) return zTablicy(klasa);

  return policzona([klasa, srodowisko.wiekObciazenia, ...(materialy.cement === undefined ? [] : [Wybor.zPola(materialy, 'cement')])]);
}

export function granicaStali(stal: Stal, projekt: Partial<Pick<Projekt, 'materialy'>>, ktora: 'stalPodluzna' | 'stalStrzemion'): Liczba {
  const { materialy } = Liczba.dane(projekt);

  return Liczba.zNormy(stal.fyk, ZALACZNIK_STALI, ...(materialy ? [Wybor.zPola(materialy, ktora)] : []));
}

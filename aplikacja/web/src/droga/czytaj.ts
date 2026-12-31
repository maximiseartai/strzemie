import { useMemo } from 'react';
import { droga, Liczba, zrodlaKroku, type Krok, type WynikAnalizy, type WynikPlyty } from '@strzemie/silnik';
import { DrogaStropu, policzSily, type Teczka } from '@strzemie/strop';
import { krokiWarunku } from '../obliczenia/kroki.ts';
import { jestPlyta, useAnaliza } from '../stan/analiza.ts';
import { useTeczka } from '../stan/teczka.ts';
import { useUklad } from '../stan/uklad.ts';
import { useDroga, type OtwartaDroga } from './stan.ts';
import { przekrojDrogi, wierszeDrogi, type Dokumenty, type WierszDrogi } from './wiersze.ts';

type Policzona = Extract<WynikAnalizy | WynikPlyty, { ok: true }>;

interface OtwartyElement {
  readonly id: string;
  readonly nr: number;
}

export interface CzytanaDroga {
  readonly dokumenty: Dokumenty;
  readonly szlak: readonly WierszDrogi[];
  readonly opis: string | null;
  readonly symbol: string | null;
  readonly poczatek: string;
  readonly liczba: Liczba;
  readonly wiersze: readonly WierszDrogi[];
  readonly przekroj_m: number | null;
}

const NIC_WYZEJ = () => null;

export function dokumentyDrogi(wynik: Policzona, teczka: Teczka | null, element: OtwartyElement | null): Dokumenty {
  const { projekt } = wynik.model;

  if (!teczka || !element) return { projekt, teczka: null, element: null, skad: NIC_WYZEJ };
  const { skad } = new DrogaStropu(teczka, policzSily(teczka)).zna({ element: element.id, nr: element.nr }, projekt, ...(jestPlyta(wynik) ? [wynik.plyta] : []));

  return { projekt, teczka, element: element.id, skad };
}

export function czytajDroge(kroki: readonly Krok[], { krok: nr, wglab }: Pick<OtwartaDroga, 'krok' | 'wglab'>, dokumenty: Dokumenty): CzytanaDroga | null {
  const pierwszy = kroki[nr];

  if (!pierwszy || !zrodlaKroku(pierwszy)) return null;
  const szlak: WierszDrogi[] = [];
  let liczba = Liczba.zKroku(pierwszy);
  let przekroj_m = przekrojDrogi(dokumenty, liczba);

  for (const i of wglab) {
    const wiersz = wierszeDrogi(dokumenty, liczba)[i];

    if (!wiersz?.liczba) return null;
    szlak.push(wiersz);
    liczba = wiersz.liczba;
    przekroj_m = przekrojDrogi(dokumenty, liczba) ?? przekroj_m;
  }

  return { dokumenty, szlak, liczba, poczatek: pierwszy.symbol, opis: szlak.length === 0 ? pierwszy.opis : liczba.krok?.opis ?? null, symbol: szlak.length === 0 ? pierwszy.symbol : liczba.krok?.symbol ?? null, wiersze: wierszeDrogi(dokumenty, liczba), przekroj_m };
}

export function krokiNaDrodze(kroki: readonly Krok[], nr: number, { skad }: Dokumenty): ReadonlySet<number> {
  const pierwszy = kroki[nr];

  if (!pierwszy) return new Set();
  const zrodla = new Set(droga(Liczba.zKroku(pierwszy), skad).liczby.flatMap(({ krok }) => (krok?.z ? [krok.z] : [])));

  return new Set(kroki.flatMap((k, i) => (k.z && zrodla.has(k.z) ? [i] : [])));
}

function useDokumentyDrogi(potrzebne: boolean): Dokumenty | null {
  const wynik = useAnaliza();
  const teczka = useTeczka((s) => s.teczka);
  const element = useUklad((s) => s.pret?.element ?? null);

  return useMemo(() => (potrzebne && wynik.ok ? dokumentyDrogi(wynik, teczka, element) : null), [potrzebne, wynik, teczka, element]);
}

export function useCzytanaDroga(): CzytanaDroga | null {
  const wynik = useAnaliza();
  const otwarta = useDroga((s) => s.otwarta);
  const dokumenty = useDokumentyDrogi(otwarta !== null);

  return useMemo(() => {
    if (!wynik.ok || !otwarta || !dokumenty) return null;
    const czytana = czytajDroge(krokiWarunku(wynik, otwarta.sprawdzenie), otwarta, dokumenty);

    return czytana && { ...czytana, przekroj_m: czytana.przekroj_m ?? wynik.analiza.sprawdzenia.find((s) => s.id === otwarta.sprawdzenie)?.x ?? null };
  }, [wynik, otwarta, dokumenty]);
}

export function useNaDrodze(sprawdzenie: string, kroki: readonly Krok[]): ReadonlySet<number> | null {
  const nr = useDroga((s) => (s.otwarta?.sprawdzenie === sprawdzenie ? s.otwarta.krok : null));
  const dokumenty = useDokumentyDrogi(nr !== null);

  return useMemo(() => (nr === null || !dokumenty ? null : krokiNaDrodze(kroki, nr, dokumenty)), [nr, kroki, dokumenty]);
}

import { useEffect, useMemo } from 'react';
import { niepoliczoneStalowe, stalowe, zapamietajSkroty, type SkrotPreta } from '@strzemie/edycja/belka-stalowa';
import type { Uklad } from '@strzemie/uklady';
import { kolejkaKawalkow, useWynikZWatku } from '../stan/kolejka-watku.ts';
import Pracownik from './stal-w-tle.worker.ts?worker&inline';

interface PytanieOStal {
  readonly u: Uklad;
  readonly brakuje: readonly string[];
}

export interface UmowaStali {
  readonly pytanie: PytanieOStal;
  readonly kawalek: readonly SkrotPreta[];
  readonly odpowiedz: readonly SkrotPreta[];
}

export interface PostepStali {
  readonly policzono: number;
  readonly wszystkich: number;
}

const NAJWIECEJ_NA_EKRANIE = 8;

const liczenie = kolejkaKawalkow<UmowaStali>(() => new Pracownik(), (dotad, kawalek) => [...(dotad ?? []), ...kawalek], {
  toSamo: (a, b) => a.u === b.u,
  zapamietaj: ({ u }, { wynik }) => zapamietajSkroty(u, wynik),
  gdyNiktNieCzeka: () => 'przerwijPoKawalku',
});

export function useStalWTle(u: Uklad, potrzebna: boolean): PostepStali | null {
  const pytanie = useMemo((): PytanieOStal | null => {
    const brakuje = potrzebna ? niepoliczoneStalowe(u) : [];

    return brakuje.length > NAJWIECEJ_NA_EKRANIE ? { u, brakuje } : null;
  }, [u, potrzebna]);

  const odpowiedz = useWynikZWatku(liczenie, pytanie);
  const swoja = odpowiedz?.pytanie === pytanie ? odpowiedz : null;
  const czesc = swoja?.stan === 'liczy' ? swoja.wynik : null;

  useEffect(() => { if (czesc) zapamietajSkroty(u, czesc); }, [u, czesc]);

  if (pytanie === null || (swoja !== null && swoja.stan !== 'liczy')) return null;
  const wszystkich = stalowe(u).length;

  return { policzono: wszystkich - pytanie.brakuje.length + (czesc?.length ?? 0), wszystkich };
}

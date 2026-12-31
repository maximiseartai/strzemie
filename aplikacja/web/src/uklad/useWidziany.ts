/** To, co jest na ekranie ramy: obwiednia, schemat albo wszystko naraz. Zdanie, rysunek, wykresy i lista pytają o to samo miejsce. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { ramaWKombinacjach, skladKombinacji, type SkladnikKombinacji, type Uklad } from '@strzemie/uklady';
import { kolejkaWatku } from '../stan/kolejka-watku.ts';
import { useUklad } from '../stan/uklad.ts';
import { gotowa, jestDuza, najwieksze, obwiednie, wMiejscu, zapamietaj, type Obwiednie, type WMiejscu } from './obwiednia.ts';
import { obwiedniaWTle, type PytanieOObwiednie } from './obwiednia-w-tle.ts';
import { coWidac, useRysowanie, type Pokaz } from './stan.ts';
import { jestObliczona, widziany, wynikRamy, type WynikRamy } from './wynik.ts';
import Pracownik from './obwiednia.worker.ts?worker&inline';

/** Ostatnia obwiednia. Gdy duża rama liczy się w tle, stoi na ekranie, aż przyjdzie nowa. */
let ostatnia: { sesja: number; o: Obwiednie | null } | null = null;

const liczenie = kolejkaWatku<Pick<PytanieOObwiednie, 'u' | 'stan'>, Obwiednie>(() => new Pracownik());

const RAMA = Symbol('obwiednia ramy');

const wTle = obwiedniaWTle(
  ({ u, stan }, oddaj) => liczenie.zapytaj(RAMA, { u, stan }, oddaj),
  ({ u, stan, sesja }, o) => {
    zapamietaj(u, stan, o);
    ostatnia = { sesja, o };
  },
);

/** null = rama nie ma obwiedni albo pierwsza jeszcze się liczy. */
export function useObwiednie(u: Uklad, potrzebna: boolean): Obwiednie | null {
  const stan = useRysowanie((s) => s.stanObwiedni);
  const sesja = useUklad((s) => s.sesja);
  useSyncExternalStore(wTle.sluchaj, wTle.numerWyniku);
  const czeka = potrzebna && jestDuza(u) && gotowa(u, stan) === undefined;
  useEffect(() => { if (czeka) wTle.zapytaj({ u, stan, sesja }); }, [czeka, u, stan, sesja]);
  if (!potrzebna) return null;
  if (czeka) return ostatnia?.sesja === sesja && ostatnia.o?.stan === stan && ostatnia.o.skrajne.length === u.prety.length ? ostatnia.o : null;
  const o = obwiednie(u, stan);
  ostatnia = { sesja, o };
  return o;
}

export function usePokaz(u: Uklad): Pokaz {
  const pokaz = useRysowanie((s) => s.pokaz);
  return useMemo(() => coWidac(u, pokaz), [u, pokaz]);
}

export function useWidziany(u: Uklad): { co: Pokaz; wynik: WynikRamy } {
  const co = usePokaz(u);
  const calosc = wynikRamy(u);
  const o = useObwiednie(u, co === 'obwiednia' && jestObliczona(calosc) && calosc.stan === 'gotowe');
  return { co, wynik: widziany(u, calosc, co, o) };
}

/** Kombinacja wskazanego miejsca, a gdy nikt niczego nie wskazuje, tego z największą wartością. */
export function useKombinacja(u: Uklad, wynik: WynikRamy): WMiejscu | null {
  const wskazane = useRysowanie((s) => s.wskazane);
  const wykres = useRysowanie((s) => s.wykres ?? s.kolory ?? 'M');
  const o = jestObliczona(wynik) ? wynik.obwiednia : undefined;
  return useMemo(() => {
    if (!o) return null;
    const gdzie = wskazane && u.prety.some((p) => p.id === wskazane.pret) ? wskazane : najwieksze(u, o, wykres);
    return wMiejscu(u, o.stan, gdzie);
  }, [u, o, wskazane, wykres]);
}

/** Schematy z mnożnikami, które ma pokazać lista: z komórki zestawienia albo z miejsca na wykresie. */
export function useSklad(u: Uklad, wynik: WynikRamy): SkladnikKombinacji[] | null {
  const zTabeli = useRysowanie((s) => s.zTabeli);
  const miejsce = useKombinacja(u, wynik);
  return useMemo(() => {
    if (!zTabeli) return miejsce?.sklad ?? null;
    const r = ramaWKombinacjach(u);
    return r.ok && r.opis.length === zTabeli.mnozniki.length ? skladKombinacji(r, zTabeli) : null;
  }, [u, zTabeli, miejsce]);
}

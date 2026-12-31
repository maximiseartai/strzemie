/** To, co jest na ekranie ramy: obwiednia, schemat albo wszystko naraz. Zdanie, rysunek, wykresy i lista pytają o to samo miejsce. */
import { useMemo } from 'react';
import type { StanKombinacji } from '@strzemie/silnik';
import { ramaWKombinacjach, skladKombinacji, type SkladnikKombinacji, type Uklad } from '@strzemie/uklady';
import { kolejkaWatku, useWynikZWatku } from '../stan/kolejka-watku.ts';
import { useUklad } from '../stan/uklad.ts';
import { gotowa, jestDuza, najwieksze, obwiednie, wMiejscu, zapamietaj, type Obwiednie, type WMiejscu } from './obwiednia.ts';
import { coWidac, useRysowanie, type Pokaz } from './stan.ts';
import { jestObliczona, widziany, wynikRamy, type Widziany, type NieudanaObwiednia } from './wynik.ts';
import Pracownik from './obwiednia.worker.ts?worker&inline';

interface PytanieOObwiednie {
  readonly u: Uklad;
  readonly stan: StanKombinacji;
  readonly sesja: number;
}

/** Gdy duża rama liczy się w tle, ostatnia obwiednia stoi na ekranie, aż przyjdzie nowa. */
let ostatnia: { sesja: number; o: Obwiednie | null } | null = null;

export interface UmowaObwiedni {
  readonly pytanie: PytanieOObwiednie;
  readonly odpowiedz: Obwiednie | null;
}

const liczenie = kolejkaWatku<UmowaObwiedni>(() => new Pracownik(), {
  toSamo: (a, b) => a.u === b.u && a.stan === b.stan && a.sesja === b.sesja,
  zapamietaj: ({ u, stan, sesja }, { wynik }) => {
    zapamietaj(u, stan, wynik);
    ostatnia = { sesja, o: wynik };
  },
});

export function useObwiednie(u: Uklad, potrzebna: boolean): Obwiednie | NieudanaObwiednia | 'liczy' | null {
  const stan = useRysowanie((s) => s.stanObwiedni);
  const sesja = useUklad((s) => s.sesja);
  const czeka = potrzebna && jestDuza(u) && gotowa(u, stan) === undefined;
  const pytanie = useMemo(() => (czeka ? { u, stan, sesja } : null), [czeka, u, stan, sesja]);
  const odpowiedz = useWynikZWatku(liczenie, pytanie);

  if (!potrzebna) return null;

  if (czeka) {
    if (odpowiedz?.stan === 'nieudane' && odpowiedz.pytanie === pytanie) {
      ostatnia = null;

      return { powod: odpowiedz.powod };
    }

    return ostatnia?.sesja === sesja && ostatnia.o?.stan === stan && ostatnia.o.skrajne.length === u.prety.length ? ostatnia.o : 'liczy';
  }

  const o = obwiednie(u, stan);
  ostatnia = { sesja, o };

  return o;
}

export function usePokaz(u: Uklad): Pokaz {
  const pokaz = useRysowanie((s) => s.pokaz);
  return useMemo(() => coWidac(u, pokaz), [u, pokaz]);
}

export function useWidziany(u: Uklad): { co: Pokaz; wynik: Widziany } {
  const co = usePokaz(u);
  const calosc = wynikRamy(u);
  const o = useObwiednie(u, co === 'obwiednia' && jestObliczona(calosc) && calosc.stan === 'gotowe');
  return { co, wynik: widziany(u, calosc, co, o) };
}

/** Kombinacja wskazanego miejsca, a gdy nikt niczego nie wskazuje, tego z największą wartością. */
export function useKombinacja(u: Uklad, wynik: Widziany): WMiejscu | null {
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
export function useSklad(u: Uklad, wynik: Widziany): SkladnikKombinacji[] | null {
  const zTabeli = useRysowanie((s) => s.zTabeli);
  const miejsce = useKombinacja(u, wynik);
  return useMemo(() => {
    if (!zTabeli) return miejsce?.sklad ?? null;
    const r = ramaWKombinacjach(u);
    return r.ok && r.opis.length === zTabeli.mnozniki.length ? skladKombinacji(r, zTabeli) : null;
  }, [u, zTabeli, miejsce]);
}

import type { Json } from '@strzemie/edycja/json';
import { randomBytes } from 'node:crypto';
import {
  CZEKAJ_NA_CZLOWIEKA_MS, CZEKAJ_NA_OKNO_MS, KOMUNIKATY, odmowa, oknoWersji, zOdpowiedz, type Odpowiedz, type Okno, type Polecenie, type Zlecajacy,
} from '@strzemie/narzedzia';

export interface ZlecenieOkna {
  nr: number;
  kto: string;
  wazneDo: number;
  polecenie: Polecenie;
}

export type ZdarzenieOkna = { co: 'polecenie'; zlecenie: ZlecenieOkna } | { co: 'odloz' } | { co: 'koniec' };

interface Otwarte {
  id: string;
  klucz: string;
  nazwa: string;
  ostatnio: number;
  nadaj: ((z: ZdarzenieOkna) => void) | null;
  czekaja: Map<number, (o: Odpowiedz) => void>;
}

export interface MostOkien extends Okno {
  zglos(nazwa: string): { id: string; klucz: string };
  podlacz(klucz: string, nadaj: (z: ZdarzenieOkna) => void): (() => void) | null;
  odpowiedz(klucz: string, nr: number, odpowiedz: Json): boolean;
  uzyte(klucz: string, nazwa: string): boolean;
  ile(): number;
  zamknij(): void;
}

export interface Zegar {
  teraz(): number;
  zaplanuj(f: () => void, ms: number): () => void;
}

const ZEGAR_SYSTEMU: Zegar = {
  teraz: () => Date.now(),
  zaplanuj: (f, ms) => {
    const z = setTimeout(f, ms);
    z.unref();

    return () => clearTimeout(z);
  },
};

const NAJWIECEJ_OKIEN = 3;

const CZEKAJ_NA_PODLACZENIE_MS = 10_000;

export function nowyMost(adres: () => string, zegar: Zegar = ZEGAR_SYSTEMU): MostOkien {
  const okna = new Map<string, Otwarte>();
  let nr = 0;
  let kolejnosc = 0;

  const poKluczu = (klucz: string): Otwarte | undefined => [...okna.values()].find((o) => o.klucz === klucz);
  const podlaczone = (): Otwarte[] => [...okna.values()].filter((o) => o.nadaj !== null).toSorted((a, b) => b.ostatnio - a.ostatnio);

  const usun = (o: Otwarte): void => {
    okna.delete(o.id);

    for (const oddaj of o.czekaja.values()) oddaj(odmowa(KOMUNIKATY.zamknietoWTrakcie));
    o.czekaja.clear();
  };

  const wybierz = (p: Polecenie): Otwarte | Odpowiedz => {
    const id = 'wersja' in p ? oknoWersji(p.wersja) : p.okno;
    const [ostatnie] = podlaczone();

    if (!ostatnie) return { stan: 'brakOkna', adres: adres() };

    if (id === undefined) return ostatnie;
    const wskazane = okna.get(id);

    return wskazane?.nadaj ? wskazane : odmowa(KOMUNIKATY.nieMaTegoOkna);
  };

  const zInnymiOknami = (odpowiedz: Odpowiedz, o: Otwarte): Odpowiedz => {
    if (odpowiedz.stan !== 'migawka') return odpowiedz;
    const inne = podlaczone().filter((q) => q !== o).map((q) => ({ okno: q.id, nazwa: q.nazwa }));

    return { ...odpowiedz, adres: adres(), ...(inne.length > 0 && { inneOkna: inne }) };
  };

  const wykonaj = async (polecenie: Polecenie, { kto, przerwij }: Zlecajacy): Promise<Odpowiedz> => {
    const okno = wybierz(polecenie);

    if ('stan' in okno) return okno;
    const naCzlowieka = polecenie.co === 'usunZapisany';
    const czekaj = naCzlowieka ? CZEKAJ_NA_CZLOWIEKA_MS : CZEKAJ_NA_OKNO_MS;
    const zlecenie: ZlecenieOkna = { nr: ++nr, kto, wazneDo: zegar.teraz() + czekaj, polecenie };

    return new Promise((gotowe) => {
      const oddaj = (o: Odpowiedz) => {
        odwolaj();
        przerwij.removeEventListener('abort', przerwano);
        okno.czekaja.delete(zlecenie.nr);
        gotowe(zInnymiOknami(o, okno));
      };

      const przerwano = () => oddaj(odmowa(KOMUNIKATY.nieOdpowiada));
      const odwolaj = zegar.zaplanuj(() => oddaj(odmowa(naCzlowieka ? KOMUNIKATY.czlowiekNieOdpowiedzial : KOMUNIKATY.nieOdpowiada)), czekaj);

      if (przerwij.aborted) return oddaj(odmowa(KOMUNIKATY.nieOdpowiada));
      przerwij.addEventListener('abort', przerwano, { once: true });
      okno.czekaja.set(zlecenie.nr, oddaj);
      okno.nadaj!({ co: 'polecenie', zlecenie });
    });
  };

  return {
    wykonaj,
    zglos: (nazwa) => {
      let id = '';

      do id = randomBytes(3).toString('hex'); while (okna.has(id));
      const o: Otwarte = { id, klucz: randomBytes(24).toString('base64url'), nazwa, ostatnio: ++kolejnosc, nadaj: null, czekaja: new Map() };
      okna.set(id, o);
      zegar.zaplanuj(() => { if (o.nadaj === null) usun(o); }, CZEKAJ_NA_PODLACZENIE_MS);

      return { id, klucz: o.klucz };
    },
    podlacz: (klucz, nadaj) => {
      const o = poKluczu(klucz);

      if (!o || o.nadaj) return null;
      o.nadaj = nadaj;

      for (const dawne of podlaczone().slice(NAJWIECEJ_OKIEN)) {
        dawne.nadaj?.({ co: 'odloz' });
        usun(dawne);
      }

      return () => usun(o);
    },
    odpowiedz: (klucz, numer, tresc) => {
      const oddaj = poKluczu(klucz)?.czekaja.get(numer);

      if (!oddaj) return false;
      const o = zOdpowiedz.safeParse(tresc);
      oddaj(o.success ? o.data : odmowa(KOMUNIKATY.nieOdpowiada));

      return true;
    },
    uzyte: (klucz, nazwa) => {
      const o = poKluczu(klucz);

      if (!o) return false;
      o.ostatnio = ++kolejnosc;
      o.nazwa = nazwa;

      return true;
    },
    ile: () => podlaczone().length,
    zamknij: () => {
      for (const o of okna.values()) {
        o.nadaj?.({ co: 'koniec' });
        usun(o);
      }
    },
  };
}

/** Rozpoznanie i lista wszystkich powodów. Działa w osobnym wątku, bo sprawdza kilkaset rachunków tej samej belki. */
import {
  nazwaWariantu, przygotujRachunek, rozpoznaj, zrodlaRoznicy, type CudzaLiczba, type IdPowodu, type Projekt, type PytanieOWynik, type Rachunek, type Rozpoznanie, type Zalozenia,
} from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Zadanie {
  projekt: Projekt;
  liczby: CudzaLiczba[];
  /** Wielkość, na której widać skutek każdego powodu z listy. */
  wzor: PytanieOWynik;
}

export interface PowodZListy {
  powod: IdPowodu;
  nazwa: string;
  opis: string;
  zalozenia: Zalozenia;
  /** Ile razy większa jest z nim wielkość `wzor`. */
  zmiana: number;
  /** Podpora, przy której widać skutek, gdy sam `wzor` się nie zmienia. */
  nad: string | null;
}

export interface Wynik {
  rozpoznanie: Rozpoznanie | null;
  /** Każdy powód, który w tej belce coś zmienia, od największego skutku. */
  powody: PowodZListy[];
}

let ostatni: { zapis: string; rachunek: Rachunek | null } | null = null;

export function policz({ projekt, liczby, wzor }: Zadanie): Wynik {
  const zapis = JSON.stringify(projekt);
  if (ostatni?.zapis !== zapis) ostatni = { zapis, rachunek: przygotujRachunek(projekt) };
  const { rachunek } = ostatni;
  if (!rachunek) return { rozpoznanie: null, powody: [] };
  const swoja = rachunek.licz(wzor, {});
  const { warianty, rodziny, nadPodpora } = zrodlaRoznicy(rachunek, [{ ...wzor, wartosc: swoja, dokladnosc: 0 }]);
  const konkretne = [
    ...warianty.filter((w) => !w.mnozniki), ...nadPodpora, ...rodziny.map((r) => { const q = wymagane(r.probki[Math.floor(r.probki.length * 0.6)], 'próbka powodu'); return { powod: r.powod, opis: r.opis(q.t), zalozenia: q.zalozenia }; }),
  ];
  /** Podpora z największym momentem. Sposób liczenia tego momentu nie zmienia nic w przęśle, a warto go zobaczyć. */
  const podpora = rachunek.podpory.map((p, nr) => ({ id: p.id, pytanie: { wielkosc: 'M', miejsce: { rodzaj: 'podpora', nr } } as const, M: Math.abs(rachunek.licz({ wielkosc: 'M', miejsce: { rodzaj: 'podpora', nr } }, {})) }))
    .filter((p) => Number.isFinite(p.M)).sort((a, b) => b.M - a.M)[0];
  const powody = new Map<string, PowodZListy>();
  for (const w of konkretne) {
    const nazwa = nazwaWariantu(w);
    if (powody.has(nazwa)) continue;
    const { powod, opis, zalozenia } = w;
    const wprost = rachunek.licz(wzor, zalozenia) / swoja;
    const przyPodporze = podpora ? Math.abs(rachunek.licz(podpora.pytanie, zalozenia)) / podpora.M : NaN;
    const widac = (z: number) => Number.isFinite(z) && Math.abs(z - 1) > 5e-4;
    if (widac(wprost)) powody.set(nazwa, { powod, nazwa, opis, zalozenia, zmiana: wprost, nad: null });
    else if (podpora && widac(przyPodporze)) powody.set(nazwa, { powod, nazwa, opis, zalozenia, zmiana: przyPodporze, nad: podpora.id });
  }
  return {
    rozpoznanie: liczby.length > 0 ? rozpoznaj(rachunek, liczby) : null,
    powody: [...powody.values()].sort((a, b) => Math.abs(b.zmiana - 1) - Math.abs(a.zmiana - 1)),
  };
}

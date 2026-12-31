import { bezResztek, ostrzezenia, policzUklad, skalaRuchu, zdejmijWiez, type ObciazenieUkladu, type Policzony, type Rachunek, type Uklad, type WiezUkladu, type ZUwagami } from '@strzemie/uklady';
import { przesuniecie, type RuchReakcji } from './linieWplywu.ts';
import { bezWydluzen } from './metodaPrzemieszczen.ts';
import { metodaSil, rownania, sztywnoscPorownawcza, wspolczynnik } from './metodaSil.ts';
import { rozpiszPrace, type Praca } from './praca.ts';
import { obrotPrzekroju } from './przemieszczenie.ts';
import { reakcjePodpor } from './reakcje.ts';
import { ukladyPodstawowe } from './wiezi.ts';
import { jestPlaski, odPrzypadku, PRZYCZYNY } from './zadanie.ts';

export type JednostkoweDzialanie =
  | { co: 'sila'; pret: string; x: number; kierunek: 'poziomo' | 'pionowo' }
  | { co: 'moment'; pret: string; x: number }
  | { co: 'podpora'; wezel: string; ruch: RuchReakcji };

export type Twierdzenie = 'o wzajemności przemieszczeń' | 'o wzajemności reakcji' | 'o wzajemności reakcji i przemieszczeń';

export interface RozwiazanieMetodaSil {
  zdjete: WiezUkladu[];
  delta: number[][];
  wolne: number[];
  X: number[];
}

export interface StanWzajemnosci {
  dzialanie: JednostkoweDzialanie;
  obciazenie: ObciazenieUkladu;
  rachunek: Rachunek;
  odpowiedz: number;
  metodaSil: RozwiazanieMetodaSil | null;
  praca: { jednostkowy: Rachunek; praca: Praca } | null;
}

export interface Wzajemnosc extends ZUwagami {
  uklad: Uklad;
  EI: number;
  twierdzenie: Twierdzenie;
  znak: 1 | -1;
  stany: [StanWzajemnosci, StanWzajemnosci];
}

export type WynikWzajemnosci = { ok: true; wzajemnosc: Wzajemnosc } | { ok: false; powod: string };

const NAZWY = ['stan1', 'stan2'] as const;

const METR_W_MM = 1000;

function obciazenieJedynka(d: JednostkoweDzialanie, przypadek: string): ObciazenieUkladu {
  const wspolne = { id: przypadek, przypadek };

  if (d.co === 'sila') return { ...wspolne, rodzaj: 'sila', prety: [d.pret], x: d.x, P: 1, ...(d.kierunek === 'poziomo' && { pochylenie: 90 }) };

  if (d.co === 'moment') return { ...wspolne, rodzaj: 'moment', prety: [d.pret], x: d.x, M: 1 };

  return { ...wspolne, rodzaj: 'osiadanie', wezel: d.wezel, ruch: d.ruch === 'x' ? { x: METR_W_MM } : d.ruch === 'y' ? { y: -METR_W_MM } : { wokolZ: -METR_W_MM } };
}

function odpowiedzWMiejscu(r: Rachunek, d: JednostkoweDzialanie): number {
  if (d.co === 'podpora') {
    const reakcja = reakcjePodpor(r).find((q) => q.wezel === d.wezel && q.ruch === d.ruch)?.wartosc ?? 0;

    return d.ruch === 'y' ? 0 - reakcja : reakcja;
  }

  const nr = r.wynik.model.numerPreta.get(d.pret)!;

  const skala = skalaRuchu(r.wynik, r.stan);

  return d.co === 'moment' ? bezResztek(obrotPrzekroju(r.wynik, r.stan, nr, d.x), skala.obrot) : bezResztek(przesuniecie(r, nr, d.x, d.kierunek), skala.przesuniecie);
}

function rozwiazanie(uklad: Uklad, zdjete: WiezUkladu[] | undefined, obciazenie: ObciazenieUkladu, przypadek: Uklad['przypadki'][number]): RozwiazanieMetodaSil | null {
  const m = zdjete && metodaSil({ ...uklad, przypadki: [przypadek], obciazenia: [obciazenie] }, zdjete);

  if (!zdjete || !m) return null;

  const { X } = rownania(m, PRZYCZYNY);

  return {
    zdjete,
    X,
    delta: zdjete.map((_, i) => zdjete.map((_w, k) => wspolczynnik(m, i, k))),
    wolne: zdjete.map((_, i) => PRZYCZYNY.reduce((suma, p) => suma + m.wolne[p][i]!.razem, 0) - m.prawa[i]!),
  };
}

function twierdzenieDla(a: JednostkoweDzialanie, b: JednostkoweDzialanie): Twierdzenie {
  if (a.co === 'podpora' && b.co === 'podpora') return 'o wzajemności reakcji';

  return a.co === 'podpora' || b.co === 'podpora' ? 'o wzajemności reakcji i przemieszczeń' : 'o wzajemności przemieszczeń';
}

const przypadkiStanow = NAZWY.map((id) => ({ id, nazwa: id, dzialanie: 'G' as const }));

export function wzajemnosc(zadany: Uklad, a: JednostkoweDzialanie, b: JednostkoweDzialanie): WynikWzajemnosci {
  if (!jestPlaski(zadany)) return { ok: false, powod: 'Twierdzenia o wzajemności pokazuje się tu na układach płaskich.' };

  const uklad: Uklad = { ...bezWydluzen(zadany), obciazenia: [], kombinacje: [], elementy: [], przypadki: przypadkiStanow };
  const dzialania = [a, b] as const;
  const obciazenia = dzialania.map((d, i) => obciazenieJedynka(d, NAZWY[i]!));
  const wynik = policzUklad({ ...uklad, obciazenia });

  if (!wynik.ok) return { ok: false, powod: wynik.uwagi[0]!.tresc };

  const zdjete = ukladyPodstawowe(wynik, 1)[0];
  const podstawowy: Policzony | null = zdjete ? policzonyAlboNull({ ...zdjete.reduce(zdejmijWiez, uklad), obciazenia: obciazenia.filter((_, i) => dzialania[i]!.co !== 'podpora') }) : wynik;

  const stan = (nr: 0 | 1): StanWzajemnosci => {
    const inny = nr === 0 ? 1 : 0;
    const rachunek = odPrzypadku(wynik, NAZWY[nr]);
    const jednostkowy = podstawowy && dzialania[inny].co !== 'podpora' ? odPrzypadku(podstawowy, NAZWY[inny]) : null;

    return {
      dzialanie: dzialania[nr],
      obciazenie: obciazenia[nr]!,
      rachunek,
      odpowiedz: odpowiedzWMiejscu(rachunek, dzialania[inny]),
      metodaSil: rozwiazanie(uklad, zdjete, obciazenia[nr]!, przypadkiStanow[nr]!),
      praca: jednostkowy && { jednostkowy, praca: rozpiszPrace(jednostkowy, rachunek) },
    };
  };

  const twierdzenie = twierdzenieDla(a, b);

  return {
    ok: true,
    wzajemnosc: { uklad, EI: sztywnoscPorownawcza(uklad), twierdzenie, znak: twierdzenie === 'o wzajemności reakcji i przemieszczeń' ? -1 : 1, stany: [stan(0), stan(1)], uwagi: ostrzezenia(wynik) },
  };
}

function policzonyAlboNull(uklad: Uklad): Policzony | null {
  const wynik = policzUklad(uklad);

  return wynik.ok ? wynik : null;
}

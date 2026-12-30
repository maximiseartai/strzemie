/**
 * Porównanie kształtów przekroju: ta sama belka, podpory, obciążenie i zbrojenie, inny beton.
 * `tenSamBeton` dobiera wymiary tak, żeby różnił się sam kształt, a nie ilość betonu.
 */
import { analizuj, przekrojW } from './analizuj.ts';
import { PRZEKROJE_DOMYSLNE, type IdKsztaltu } from './domyslne.ts';
import { geometriaPrzekroju, type Geometria } from './przekroj/geometria.ts';
import type { GrupaPretow, Projekt, Przekroj } from './schemat.ts';
import { odpowiedz } from './sgu/odpowiedz.ts';
import type { WynikAnalizy } from './wyniki.ts';

/** Liczby, które warto postawić obok siebie. Nośności i naprężenia w miejscu, w którym każda belka jest najmocniej obciążona. */
export interface LiczbyPorownania {
  /** mm². */
  A: number;
  /** mm⁴. */
  I: number;
  /** Moment rysujący, kNm. */
  Mcr: number;
  /** kNm. */
  MRd: number;
  /** kN. */
  VRd: number;
  VRdmax: number;
  /** kNm. */
  TRd: number;
  /** Największe ugięcie po latach, mm, bez znaku. */
  ugiecie: number;
  /** Najszersza rysa, mm. */
  rysa: number;
  /** Naprężenia pod obciążeniem charakterystycznym, MPa: ściskanie betonu, rozciąganie prętów i największe ścinanie. */
  sigmaBetonu: number;
  sigmaStali: number;
  tau: number;
  /** Największe wykorzystanie nośności, 1 = wyczerpanie. */
  wytezenie: number;
}

export interface PorownanyPrzekroj {
  przekroj: Przekroj;
  geometria: Geometria;
  /** Projekt, który został policzony. Od wejściowego różni się przekrojem i tym, gdzie leżą pręty. */
  projekt: Projekt;
  wynik: WynikAnalizy;
  /** null, gdy belki nie da się policzyć. */
  liczby: LiczbyPorownania | null;
  /** Różnica względem pierwszego przekroju, %. null dla pierwszego i wtedy, gdy któregoś nie da się policzyć. */
  roznica: Record<keyof LiczbyPorownania, number> | null;
}

/** Każdy przekrój liczony jest tym samym silnikiem co zwykła belka. Pierwszy jest punktem odniesienia dla różnic. */
export function porownajPrzekroje(projekt: Projekt, przekroje: readonly Przekroj[]): PorownanyPrzekroj[] {
  const policzone = przekroje.map((przekroj): Omit<PorownanyPrzekroj, 'roznica'> => {
    const wariant = zPrzekrojem(projekt, przekroj);
    const wynik = analizuj(wariant);
    return { przekroj, geometria: geometriaPrzekroju(przekroj), projekt: wariant, wynik, liczby: wynik.ok ? liczby(wynik) : null };
  });
  const wzor = policzone[0]?.liczby ?? null;
  return policzone.map((p, i) => ({ ...p, roznica: i > 0 && wzor && p.liczby ? roznice(wzor, p.liczby) : null }));
}

function liczby(wynik: Extract<WynikAnalizy, { ok: true }>): LiczbyPorownania {
  const { model, analiza: { nosnosci, stany, wytezenia, sgn } } = wynik;
  const najwiekszy = (wartosc: (i: number) => number): number => {
    let k = 0;
    for (let i = 1; i < model.x.length; i++) if (wartosc(i) > wartosc(k)) k = i;
    return k;
  };
  const iM = najwiekszy((i) => Math.max(sgn.Mmax[i]!, -sgn.Mmin[i]!));
  const iV = najwiekszy((i) => Math.max(sgn.Vmax[i]!, -sgn.Vmin[i]!));
  const strona = sgn.Mmax[iM]! >= -sgn.Mmin[iM]! ? 'dol' : 'gora';
  const sekcja = model.sekcje[model.sekcjaStacji[iM]!]!;
  const wZginaniu = przekrojW(wynik, 'charakterystyczna', model.x[iM]!);
  const wScinaniu = przekrojW(wynik, 'charakterystyczna', model.x[iV]!);
  const max = (t: ArrayLike<number>) => Array.from(t).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return {
    A: model.geometria.A,
    I: model.geometria.I,
    Mcr: odpowiedz(model, sekcja, strona, { rodzaj: 'obliczeniowe' }).Mcr / 1e6,
    MRd: (strona === 'dol' ? nosnosci.MRdDol : nosnosci.MRdGora)[iM]!,
    VRd: nosnosci.VRd[iV]!,
    VRdmax: nosnosci.VRdmax[iV]!,
    TRd: nosnosci.TRd[iV]!,
    ugiecie: max(stany.quasiStala.ugiecie),
    rysa: max(stany.quasiStala.rysa),
    sigmaBetonu: wZginaniu.beton.reduce((m, p) => Math.max(m, -p.sigma), 0),
    sigmaStali: wZginaniu.prety.reduce((m, p) => Math.max(m, p.sigma), 0),
    tau: wScinaniu.tau.najwieksze.tau,
    wytezenie: max(wytezenia.miarodajne),
  };
}

const roznice = (a: LiczbyPorownania, b: LiczbyPorownania): Record<keyof LiczbyPorownania, number> =>
  Object.fromEntries((Object.keys(a) as (keyof LiczbyPorownania)[]).map((k) => [k, a[k] === b[k] ? 0 : (b[k] / a[k] - 1) * 100])) as Record<keyof LiczbyPorownania, number>;

/**
 * Ten sam projekt z innym przekrojem. Przy zmianie kształtu pręty przechodzą tam, gdzie układa się je w takiej belce:
 * w półce dolnej i górnej dwuteownika oraz skrzynki i w dolnej półce belki odwróconej.
 */
export function zPrzekrojem(projekt: Projekt, przekroj: Przekroj): Projekt {
  const stary = projekt.przekroj;
  const tenSam = stary.ksztalt === przekroj.ksztalt && (!('polka' in stary) || !('polka' in przekroj) || stary.polka === przekroj.polka);
  if (tenSam) return { ...projekt, przekroj };
  const prety = projekt.zbrojenie.prety.map((g): GrupaPretow => {
    const { zasieg: _, ...reszta } = g;
    return g.polozenie !== 'bok' && pretyWPolce(przekroj, g.polozenie) ? { ...reszta, zasieg: 'polka' } : reszta;
  });
  return { ...projekt, przekroj, zbrojenie: { ...projekt.zbrojenie, prety } };
}

function pretyWPolce(p: Przekroj, strona: 'dol' | 'gora'): boolean {
  switch (p.ksztalt) {
    case 'dwuteowy':
    case 'skrzynkowy':
      return true;
    case 'teowy':
    case 'katowy':
      return p.polka === 'dol' && strona === 'dol';
    case 'prostokat':
    case 'trapezowy':
      return false;
    default:
      return p satisfies never;
  }
}

/** Cieńszego środnika ani ścianki nie proponujemy, mm. */
const NAJCIENSZY = 120;
/** Najcieńsza półka i płyta, mm. */
const NAJCIENSZA_POLKA = { monolityczna: 80, prefabrykowana: 100 } as const;

export interface TenSamBeton {
  przekroj: Przekroj;
  /** null = pole jest równe. W przeciwnym razie zdanie, co program musiał zmienić albo dlaczego pole się różni. */
  komunikat: string | null;
}

/**
 * Przekrój innego kształtu o tym samym polu i wysokości. Proporcje półek bierze z wymiarów domyślnych, a grubość środnika
 * wylicza z pola: b_w = (A - pola półek) / (h - wysokości półek), w skrzynce tak samo dla dwóch ścianek.
 */
export function tenSamBeton(przekroj: Przekroj, ksztalt: IdKsztaltu): TenSamBeton {
  const { A } = geometriaPrzekroju(przekroj);
  const { h } = przekroj;
  const wzor = PRZEKROJE_DOMYSLNE[ksztalt];
  const srednia = A / h;
  // Kształt domyślny rozciągnięty do tej wysokości i tego pola. Szerokości rosną tak samo, więc proporcje zostają.
  const wPionie = h / wzor.h;
  const wPoziomie = srednia / (geometriaPrzekroju(wzor).A / wzor.h);
  const szer = (v: number) => doDziesiatek(v * wPoziomie);
  const grub = (v: number, min: number) => Math.max(min, doDziesiatek(v * wPionie));
  switch (wzor.ksztalt) {
    case 'prostokat':
      return wynik({ ksztalt: 'prostokat', b: dokladnie(srednia), h });
    case 'trapezowy': {
      const bd = dokladnie((2 * srednia * wzor.bd) / (wzor.bg + wzor.bd));
      return wynik({ ksztalt: 'trapezowy', bg: dokladnie(2 * srednia - bd), bd, h });
    }
    case 'teowy':
    case 'katowy': {
      const hf = grub(wzor.hf, NAJCIENSZA_POLKA.monolityczna);
      const { srodnik: bw, szerokosc: bf, zwezone } = dobierz(A, h, 1, NAJCIENSZY, szer(wzor.bf), [hf]);
      return wynik({ ...wzor, h, bw, bf, hf }, zwezone);
    }
    case 'dwuteowy': {
      const [hg, hd] = [grub(wzor.hg, NAJCIENSZA_POLKA.prefabrykowana), grub(wzor.hd, NAJCIENSZA_POLKA.prefabrykowana)];
      const { srodnik: bw, szerokosc: b, zwezone } = dobierz(A, h, 1, NAJCIENSZY, szer(wzor.bg), [hg, hd]);
      return wynik({ ...wzor, h, bw, bg: b, bd: b, hg, hd, skosG: 0, skosD: 0 }, zwezone);
    }
    case 'skrzynkowy': {
      const [tg, td] = [grub(wzor.tg, NAJCIENSZA_POLKA.prefabrykowana), grub(wzor.td, NAJCIENSZA_POLKA.prefabrykowana)];
      const { srodnik: tw, szerokosc: b, zwezone } = dobierz(A, h, 2, NAJCIENSZY, szer(wzor.b), [tg, td]);
      return wynik({ ...wzor, h, b, tw, tg, td, wspornik: 0 }, zwezone);
    }
    default:
      return wzor satisfies never;
  }
}

const doDziesiatek = (v: number): number => Math.round(v / 10) * 10;
/** Setna milimetra nie zmienia pola, a liczba w polu formularza zostaje krótka. */
const dokladnie = (v: number): number => Math.round(v * 100) / 100;

/** Grubość środnika z pola. Gdy wychodzi za mała, zostaje najmniejsza, a pole wyrównuje szerokość półek. */
function dobierz(A: number, h: number, srodnikow: number, min: number, szerokosc: number, polki: readonly number[]) {
  const wysokoscPolek = polki.reduce((s, t) => s + t, 0);
  const miedzy = Math.max(h - wysokoscPolek, 1);
  const srodnik = (A - szerokosc * wysokoscPolek) / miedzy / srodnikow;
  if (srodnik >= min) return { srodnik: dokladnie(srodnik), szerokosc, zwezone: false };
  return { srodnik: min, szerokosc: dokladnie((A - srodnikow * min * miedzy) / wysokoscPolek), zwezone: true };
}

function wynik(przekroj: Przekroj, zwezone = false): TenSamBeton {
  if (!mozliwy(przekroj)) {
    return {
      przekroj: najmniejszy(przekroj),
      komunikat: `Tyle betonu nie wystarcza na ten kształt przy wysokości ${przekroj.h} mm. Najmniejszy taki przekrój ma go więcej, więc porównanie nie jest równe.`,
    };
  }
  if (!zwezone) return { przekroj, komunikat: null };
  return {
    przekroj,
    komunikat: przekroj.ksztalt === 'skrzynkowy'
      ? `Ścianki wyszłyby cieńsze niż ${NAJCIENSZY} mm, więc mają ${NAJCIENSZY} mm, a płyty są węższe.`
      : `Środnik wyszedłby cieńszy niż ${NAJCIENSZY} mm, więc ma ${NAJCIENSZY} mm, a półki są węższe.`,
  };
}

/** Czy półka jest dalej szersza od środnika, a skrzynka ma otwór. */
function mozliwy(p: Przekroj): boolean {
  switch (p.ksztalt) {
    case 'prostokat':
    case 'trapezowy':
      return true;
    case 'teowy':
    case 'katowy':
      return p.bf > p.bw && p.hf < p.h;
    case 'dwuteowy':
      return Math.min(p.bg, p.bd) > p.bw && p.hg + p.hd < p.h;
    case 'skrzynkowy':
      return p.b > 2 * p.tw && p.tg + p.td < p.h;
    default:
      return p satisfies never;
  }
}

function najmniejszy(p: Przekroj): Przekroj {
  const h = 'hg' in p ? Math.max(p.h, p.hg + p.hd + 50) : 'tg' in p ? Math.max(p.h, p.tg + p.td + 50) : 'hf' in p ? Math.max(p.h, p.hf + 50) : p.h;
  switch (p.ksztalt) {
    case 'teowy':
    case 'katowy':
      return { ...p, h, bw: NAJCIENSZY, bf: 2 * NAJCIENSZY };
    case 'dwuteowy':
      return { ...p, h, bw: NAJCIENSZY, bg: 2 * NAJCIENSZY, bd: 2 * NAJCIENSZY };
    case 'skrzynkowy':
      return { ...p, h, tw: NAJCIENSZY, b: 3 * NAJCIENSZY };
    case 'prostokat':
    case 'trapezowy':
      return p;
    default:
      return p satisfies never;
  }
}

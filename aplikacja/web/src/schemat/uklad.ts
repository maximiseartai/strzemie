/** Rozmieszczenie rysunku w pikselach. Czysta funkcja projektu, osi i wysokości okna. */
import { geometriaPrzekroju, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { bezPodpisu } from '../dane/edycja.ts';
import { odmiana } from '../dane/opisy.ts';
import { liczba, zJednostka } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { pochylenieObciazenia, type Rzut } from '@strzemie/edycja/kierunki';
import { PLYTKA } from '../ui/etykiety.ts';
import { wartosc, type KtoraWartosc } from './gest.ts';
import { drogaDoPodpisu, rozlozNadSilami, szerokoscPodpisu, wolneMiejsce, WYS_RZEDU_PODPISOW, type Napis, type Punkt } from './podpisy.ts';
import { rozlozRzedy, wzdluzBelki, zsumuj, type Rozlozone, type Rzedy } from './rzedy.ts';
import { wPare, wymagane } from '@strzemie/silnik/krotki';

export interface Pasmo {
  o: Rozlozone;
  x1: number;
  x2: number;
  /** Dolna krawędź toru, na której stoją groty. */
  yBaza: number;
  /** Wysokość całego toru, pole chwytania. */
  tor: number;
  /** Wysokość kształtu na początku i na końcu, ze znakiem wartości. */
  h1: number;
  h2: number;
  /** W którą stronę obciążenie działa wzdłuż belki. 0 = w poprzek, jak zwykle. */
  wzdluz: -1 | 0 | 1;
}

export interface PasmoRazem {
  odcinki: { x1: number; x2: number; h1: number; h2: number }[];
  yBaza: number;
  tor: number;
  opis: string;
  nazwa: string;
  wartosc: string;
  x: number;
  y: number;
  szerokosc: number;
}

export interface Strzalka {
  x: number;
  /** Koniec bez grotu w poziomie. Inny niż `x` tylko przy sile, która działa też wzdłuż belki. */
  xOd: number;
  /** Koniec bez grotu, dla siły w górę leży na belce. */
  yOd: number;
  yDo: number;
  /** Pole chwytania, zwężone w połowie drogi do sąsiedniej siły. */
  polOd: number;
  polDo: number;
}

export interface Punktowe {
  o: Exclude<Obciazenie, { x1: number }>;
  strzalki: Strzalka[];
  /** Punkt, do którego prowadzi linia od podpisu. */
  kotwica: { x: number; y: number };
}

export interface PodpisObciazenia {
  id: string;
  ktora: KtoraWartosc;
  nazwa: string | null;
  wartosc: string;
  dopisek: string | null;
  x: number;
  y: number;
  szerokosc: number;
  drogaOdRysunku: readonly Punkt[] | null;
}

export interface NieruchomePodczasRuchu {
  rzedy: Rzedy;
  rzedyPodpisow: number;
  wachlarz: number;
}

export interface Uklad {
  wysokosc: number;
  yGora: number;
  yDol: number;
  pasma: Pasmo[];
  razem: PasmoRazem | null;
  punktowe: Punktowe[];
  podpisy: PodpisObciazenia[];
  nieruchome: NieruchomePodczasRuchu;
}

export interface Aktywne {
  id: string;
  ktora: KtoraWartosc;
  dopisek: string;
}

const JEDNOSTKA: Record<Obciazenie['rodzaj'], (v: number) => string> = {
  sila: (v) => zJednostka(v, 'sila'),
  pojazd: (v) => zJednostka(v, 'sila'),
  liniowe: (v) => zJednostka(v, 'liniowe'),
  moment: (v) => zJednostka(v, 'moment'),
  skrecajacy: (v) => zJednostka(v, 'moment'),
  skrecajace_liniowe: (v) => `${liczba(v, 'moment')}\u202fkNm/m`,
  temperatura: (v) => `${liczba(v, 'moment')}\u202f°C`,
};

export const tekstWartosci = (o: Obciazenie, ktora: KtoraWartosc): string => JEDNOSTKA[o.rodzaj](wartosc(o, ktora));

const NAJDLUZSZA_NAZWA = 40;

const KROTKA_NAZWA = 20;

const skroc = (nazwa: string, najwyzej: number): string => (nazwa.length > najwyzej ? `${nazwa.slice(0, najwyzej - 1).trimEnd()}…` : nazwa);

const nazwyOdNajdluzszej = (o: Obciazenie): (string | null)[] => [...new Set([skroc(o.nazwa, NAJDLUZSZA_NAZWA), skroc(o.nazwa, KROTKA_NAZWA)]), null];

interface Wymiary {
  pod: number;
  maxBelki: number;
  nadBelka: number;
  tor: number;
  najwiecejRzedow: number;
  strzalkaBezPasm: readonly [number, number];
  nadPasmami: readonly [number, number];
}

const OD_GORY = 8;

const PODPIS_NAD_PASMEM = 2;

const MIEDZY_RZEDAMI = 4;

const WACHLARZ = { prosto: 6, rozsuniete: 14 } as const;

function wymiarySchematu(szerokosc: number, wysokie: boolean): Wymiary {
  if (szerokosc < 560) return { pod: 36, maxBelki: 40, nadBelka: 6, tor: 18, najwiecejRzedow: 3, strzalkaBezPasm: [24, 44], nadPasmami: [12, 20] };

  return wysokie
    ? { pod: 36, maxBelki: 64, nadBelka: 8, tor: 18, najwiecejRzedow: 4, strzalkaBezPasm: [28, 64], nadPasmami: [14, 28] }
    : { pod: 35, maxBelki: 40, nadBelka: 6, tor: 14, najwiecejRzedow: 3, strzalkaBezPasm: [24, 48], nadPasmami: [10, 16] };
}

/** Najdłuższa strzałka wzdłuż belki. Przed początkiem belki jest miejsce tylko na taką. */
const NAJDLUZSZA_WZDLUZ = 36;

const NAJWIEKSZY_SKOS_NA_EKRANIE = 64;

const OBOK_LINII = 6;

const PODPIS_TRZYMA_SIE_PASMA = 16;

const NAJDALEJ_OD_POCZATKU = 240;

export interface OpcjeUkladu {
  wysokie: boolean;
  rzut?: Rzut;
  aktywne?: Aktywne | null;
  zaznaczone?: string | null;
  nieruchome?: NieruchomePodczasRuchu | null;
}

/** @param p belka już widziana z tej strony, więc obciążenia mają swoje składowe */
export function policzUklad(p: Projekt, os: OsX, { wysokie, rzut = 'boku', aktywne = null, zaznaczone = null, nieruchome: trzymane = null }: OpcjeUkladu): Uklad {
  const wymiary = wymiarySchematu(os.szerokosc, wysokie);
  const { tor } = wymiary;
  const pxNaMetr = os.doPx(1) - os.doPx(0);
  const { od: zOd, do: zDo } = geometriaPrzekroju(p.przekroj).szerokoscCalkowita;
  const hNaturalna = ((rzut === 'boku' ? p.przekroj.h : zDo - zOd) / 1000) * pxNaMetr;
  const hBelki = Math.min(Math.max(hNaturalna, 32), wymiary.maxBelki);

  const odcinki = p.obciazenia.filter((o) => 'x1' in o);
  const rzedy = trzymane?.rzedy ?? rozlozRzedy(odcinki, wymiary.najwiecejRzedow, zaznaczone);
  const wysRzedu = tor + PODPIS_NAD_PASMEM + PLYTKA.wysokosc + MIEDZY_RZEDAMI;
  const nadRzedami = rzedy.ile ? wymiary.nadBelka + rzedy.ile * wysRzedu : 0;
  const [minStrzalka, maxStrzalka] = rzedy.ile ? wPare(wymiary.nadPasmami, (v) => nadRzedami + v) : wymiary.strzalkaBezPasm;

  const yBazy = (nr: number) => -wymiary.nadBelka - nr * wysRzedu;
  const yPodpisu = (nr: number) => yBazy(nr) - tor - PODPIS_NAD_PASMEM - PLYTKA.wysokosc / 2;
  const maxQ = Math.max(...odcinki.map((o) => Math.max(Math.abs(wartosc(o, 'poczatek')), Math.abs(wartosc(o, 'koniec')))), 1e-9);

  const pasma = odcinki.flatMap((o): Pasmo[] => {
    const nr = rzedy.tor.get(o.id);

    if (nr === undefined) return [];
    const [w1, w2] = [wartosc(o, 'poczatek'), wartosc(o, 'koniec')];
    const max = Math.max(Math.abs(w1), Math.abs(w2));
    const h = tor * (0.6 + 0.4 * (max / maxQ));

    return [{
      o,
      x1: os.doPx(Math.min(o.x1, os.L)),
      x2: os.doPx(Math.min(o.x2, os.L)),
      yBaza: yBazy(nr),
      tor,
      h1: max === 0 ? 0 : (h * w1) / max,
      h2: max === 0 ? 0 : (h * w2) / max,
      wzdluz: wzdluzBelki(o) ? (pochylenieObciazenia(o) * (w1 + w2) < 0 ? -1 : 1) : 0,
    }];
  });

  const punktowe = p.obciazenia.flatMap((o): Punktowe[] => ('x1' in o ? [] : [rysunekPunktowy(o)]));

  function rysunekPunktowy(o: Punktowe['o']): Punktowe {
    const yOsi = hBelki / 2;

    if (o.rodzaj === 'temperatura') return { o, strzalki: [], kotwica: { x: os.doPx(os.L), y: o.roznica < 0 ? hBelki : 0 } };

    if (o.rodzaj === 'moment') return { o, strzalki: [], kotwica: { x: os.doPx(o.x), y: yOsi - promienMomentu(hBelki) } };

    if (o.rodzaj === 'skrecajacy') return { o, strzalki: [], kotwica: { x: os.doPx(o.x), y: -5 } };
    const maxSila = Math.max(...p.obciazenia.flatMap((v) => (v.rodzaj === 'sila' ? [Math.abs(v.P)] : v.rodzaj === 'pojazd' ? v.osie.map((w) => w.P) : [])), 1e-9);
    const dlugosc = (P: number) => minStrzalka + (maxStrzalka - minStrzalka) * (Math.abs(P) / maxSila);

    const strzalka = (x: number, P: number, d: number): Strzalka => ({
      x: os.doPx(x), xOd: os.doPx(x), yOd: P < 0 ? -1 : -d, yDo: P < 0 ? -d : -1, polOd: 0, polDo: 0,
    });

    const pochylenie = pochylenieObciazenia(o);

    if (o.rodzaj === 'sila' && Math.abs(pochylenie) > 85) {
      // Siła wzdłuż belki leży w jej osi. Gdy przed nią nie ma miejsca, wychodzi z belki, zamiast w nią wchodzić.
      const kier = pochylenie * o.P < 0 ? -1 : 1;
      const d = Math.min(dlugosc(o.P), NAJDLUZSZA_WZDLUZ);
      const x = os.doPx(o.x);
      const ogon = x - kier * d;
      const zmiescisie = ogon > 2 && ogon < os.szerokosc - 2;
      const [xOd, xDo] = zmiescisie ? [ogon, x] : [x, x + kier * d];

      return { o, strzalki: [{ x: xDo, xOd, yOd: yOsi, yDo: yOsi, polOd: 0, polDo: 0 }], kotwica: { x: (xOd + xDo) / 2, y: yOsi - 6 } };
    }

    if (o.rodzaj === 'sila' && pochylenie !== 0) {
      const d = dlugosc(o.P);
      const s = strzalka(o.x, o.P, d);
      const strona = Math.sign(pochylenie) * (o.P < 0 ? -1 : 1);
      const doBrzegu = (strona * (o.P < 0 ? -1 : 1) > 0 ? s.x : os.szerokosc - s.x) - OBOK_LINII;
      const dx = strona * Math.min(d * Math.tan((Math.min(Math.abs(pochylenie), 60) * Math.PI) / 180), NAJWIEKSZY_SKOS_NA_EKRANIE, doBrzegu);
      // Grot siły w górę jest daleko od belki, więc przesuwa się on, a nie miejsce na belce.
      const pochylona = o.P < 0 ? { ...s, x: s.x + dx, xOd: s.x } : { ...s, xOd: s.x - dx };

      return { o, strzalki: [pochylona], kotwica: { x: o.P < 0 ? pochylona.x : pochylona.xOd, y: -d } };
    }

    if (o.rodzaj === 'sila') return { o, strzalki: [strzalka(o.x, o.P, dlugosc(o.P))], kotwica: { x: os.doPx(o.x), y: -dlugosc(o.P) } };
    const d = dlugosc(Math.max(...o.osie.map((v) => v.P)));
    const strzalki = o.osie.map((v) => strzalka(o.x + v.dx, v.P, d));

    return { o, strzalki, kotwica: { x: (wymagane(strzalki[0], 'strzałka').x + wymagane(strzalki.at(-1), 'strzałka').x) / 2, y: -d } };
  }

  zwezPolaChwytania(punktowe.flatMap((s) => s.strzalki));

  const opisane = bezPodpisu(p.obciazenia);
  const najwieksza = new Map<Obciazenie['rodzaj'], number>();

  for (const o of p.obciazenia) najwieksza.set(o.rodzaj, Math.max(najwieksza.get(o.rodzaj) ?? 1e-9, najwiekszaWartosc(o)));

  const napis = (o: Obciazenie, ktora: KtoraWartosc, kotwica: number, nazwy: (string | null)[] = nazwyOdNajdluzszej(o)): Napis => {
    const aktywny = aktywne?.id === o.id && aktywne.ktora === ktora;
    const dopisek = aktywny && aktywne.dopisek ? aktywne.dopisek : null;

    return {
      id: o.id, ktora, nazwyOdNajdluzszej: dopisek ? [null] : nazwy, wartosc: tekstWartosci(o, ktora), dopisek, kotwica,
      waznosc: o.id === zaznaczone ? 2 : najwiekszaWartosc(o) / wymagane(najwieksza.get(o.rodzaj), 'największa wartość'), aktywny,
    };
  };

  const liniePrzezRzedy = (y: number) => punktowe.flatMap((s) => (s.strzalki.length
    ? s.strzalki.filter((v) => Math.min(v.yOd, v.yDo) < y).map((v) => v.x + ((v.xOd - v.x) * (y - v.yDo)) / (v.yOd - v.yDo || 1))
    : [s.kotwica.x]));

  const naPasmach = pasma.filter(({ o }) => !opisane.has(o.id)).flatMap((pasmo) => {
    const { o, x1, x2 } = pasmo;
    const nr = wymagane(rzedy.tor.get(o.id), 'tor');
    const wRzedzie = pasma.filter((v) => v !== pasmo && rzedy.tor.get(v.o.id) === nr);
    const od = Math.max(2, x1 - 400, ...wRzedzie.filter((v) => v.x2 <= x1 + 0.5).map((v) => v.x2 + 4));
    const doo = Math.min(os.szerokosc - 2, x2 + 400, ...wRzedzie.filter((v) => v.x1 >= x2 - 0.5).map((v) => v.x1 - 4));
    const jedna = wartosc(o, 'poczatek') === wartosc(o, 'koniec');

    const czesci = jedna
      ? [{ n: napis(o, 'cala', (x1 + x2) / 2), odPoczatku: true }]
      : [{ n: napis(o, 'koniec', x2, [null]), odPoczatku: false }, { n: napis(o, 'poczatek', x1), odPoczatku: true }];

    return czesci.map((c) => ({ ...c, pasmo, nr, od, do: doo, y: yPodpisu(nr) }));
  }).sort((a, b) => (a.do - a.od) - (b.do - b.od));

  const doGory = new Set<Napis>();
  const { razem: zlozone } = rzedy;
  const razem = zlozone && pasmoRazem(odcinki.filter((o) => zlozone.ids.includes(o.id)), zlozone.tor);
  let podpisyPasm: PodpisObciazenia[] = [];

  for (let wszystkieStoja = false; !wszystkieStoja;) {
    wszystkieStoja = true;
    podpisyPasm = [];
    const zajete = razem ? [{ od: razem.x - razem.szerokosc / 2 - 4, do: razem.x + razem.szerokosc / 2 + 4, y: razem.y }] : [];

    for (const c of naPasmach) {
      if (doGory.has(c.n)) continue;
      const inne = zajete.filter((z) => z.y === c.y);

      const linie = [...liniePrzezRzedy(c.y), ...naPasmach.filter((v) => doGory.has(v.n) && v.nr < c.nr).map((v) => v.n.kotwica)]
        .map((x) => ({ od: x - OBOK_LINII, do: x + OBOK_LINII }));

      const { x1, x2 } = c.pasmo;

      const ustaw = (nazwy: readonly (string | null)[], przeszkody: readonly { od: number; do: number }[], wystaje: boolean) => {
        for (const nazwa of nazwy) {
          const szerokosc = szerokoscPodpisu(nazwa, c.n.wartosc, c.n.dopisek);
          const poza = szerokosc - PODPIS_TRZYMA_SIE_PASMA;
          const przyKoncu = c.odPoczatku ? x1 + szerokosc / 2 : x2 - szerokosc / 2;

          const x = wolneMiejsce(
            przyKoncu, szerokosc,
            Math.max(c.od, c.odPoczatku && !wystaje ? x1 : x1 - poza), Math.min(c.do, c.odPoczatku || wystaje ? x2 + poza : x2), przeszkody,
          );

          if (x !== null && Math.abs(x - przyKoncu) <= NAJDALEJ_OD_POCZATKU) return { nazwa, szerokosc, x };
        }

        return null;
      };

      const samaWartosc = c.n.nazwyOdNajdluzszej.slice(-1);

      const miejsce = ustaw(c.n.nazwyOdNajdluzszej, [...linie, ...inne], false) ?? ustaw(c.n.nazwyOdNajdluzszej, [...linie, ...inne], true)
        ?? ustaw(samaWartosc, inne, false) ?? ustaw(samaWartosc, inne, true);

      if (!miejsce) {
        doGory.add(c.n);
        wszystkieStoja = false;
        break;
      }

      zajete.push({ od: miejsce.x - miejsce.szerokosc / 2 - 4, do: miejsce.x + miejsce.szerokosc / 2 + 4, y: c.y });
      podpisyPasm.push({ id: c.n.id, ktora: c.n.ktora, wartosc: c.n.wartosc, dopisek: c.n.dopisek, y: c.y, drogaOdRysunku: null, ...miejsce });
    }
  }

  const nadSilami = rozlozNadSilami([
    ...punktowe.map(({ o, kotwica }) => (o.rodzaj === 'temperatura' ? napis(o, 'cala', kotwica.x - 40, [cieplejszaStrona(o, rzut)]) : napis(o, 'cala', kotwica.x))),
    ...doGory,
  ], os.szerokosc, trzymane?.rzedyPodpisow);

  const rozsuniete = nadSilami.some((v) => v.rzad > 0 || Math.abs(v.x - v.napis.kotwica) > v.szerokosc / 2);

  const nieruchome: NieruchomePodczasRuchu = trzymane ?? {
    rzedy, rzedyPodpisow: Math.max(...nadSilami.map((v) => v.rzad), 0) + 1, wachlarz: rozsuniete ? WACHLARZ.rozsuniete : WACHLARZ.prosto,
  };

  const ySpoduRzedu = (rzad: number) => -maxStrzalka - nieruchome.wachlarz - rzad * WYS_RZEDU_PODPISOW;

  const podpisyNadSilami = nadSilami.map((v): PodpisObciazenia => {
    const { id, ktora } = v.napis;
    const kotwica = punktowe.find((q) => q.o.id === id)?.kotwica;

    const naPasmie = () => {
      const pasmo = wymagane(pasma.find((q) => q.o.id === id), 'pasmo obciążenia');

      return { x: v.napis.kotwica, y: pasmo.yBaza - Math.abs(ktora === 'koniec' ? pasmo.h2 : pasmo.h1) };
    };

    const koniec = kotwica ?? naPasmie();

    return {
      id, ktora, nazwa: v.nazwa, wartosc: v.napis.wartosc, dopisek: v.napis.dopisek, x: v.x, y: ySpoduRzedu(v.rzad) - PLYTKA.wysokosc / 2, szerokosc: v.szerokosc,
      drogaOdRysunku: drogaDoPodpisu(v, koniec, ySpoduRzedu, nieruchome.wachlarz),
    };
  });

  const nadBelka = OD_GORY + PLYTKA.wysokosc - ySpoduRzedu(nieruchome.rzedyPodpisow - 1);
  const kolejnosc = new Map(p.obciazenia.map((o, i) => [o.id, i]));

  return przesunWDol({
    wysokosc: Math.ceil(nadBelka + hBelki + wymiary.pod), yGora: 0, yDol: hBelki, pasma, razem, punktowe, nieruchome,
    podpisy: [...podpisyPasm, ...podpisyNadSilami].sort((a, b) => wymagane(kolejnosc.get(a.id), 'miejsce w kolejności') - wymagane(kolejnosc.get(b.id), 'miejsce w kolejności') || Number(a.ktora === 'koniec') - Number(b.ktora === 'koniec')),
  }, nadBelka);

  function pasmoRazem(czesci: readonly Rozlozone[], nr: number): PasmoRazem {
    const suma = zsumuj(czesci);
    const naj = suma.flatMap((s) => [s.q1, s.q2]).reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
    const stala = suma.every((s) => s.q1 === naj && s.q2 === naj);
    const skala = naj === 0 ? 0 : tor / Math.abs(naj);
    const opis = `Razem ${czesci.length} ${odmiana(czesci.length, 'inne', 'inne', 'innych')}`;
    const tekst = `${stala ? '' : 'do '}${zJednostka(naj, 'liniowe')}`;
    const x1 = os.doPx(wymagane(suma[0], 'odcinek sumy').x1);
    const y = yPodpisu(nr);
    const linie = liniePrzezRzedy(y).map((x) => ({ od: x - OBOK_LINII, do: x + OBOK_LINII }));
    const krotko = `Razem ${czesci.length}`;
    const doPrawej = os.szerokosc - 2;

    const omijaLinie = [opis, krotko].flatMap((nazwa) => {
      const szerokosc = szerokoscPodpisu(nazwa, tekst, null);
      const x = wolneMiejsce(x1 + szerokosc / 2, szerokosc, x1, doPrawej, linie);

      return x === null || x - szerokosc / 2 - x1 > NAJDALEJ_OD_POCZATKU ? [] : [{ nazwa, szerokosc, x }];
    })[0];

    const szerokoscKrotkiego = szerokoscPodpisu(krotko, tekst, null);
    const podpis = omijaLinie ?? { nazwa: krotko, szerokosc: szerokoscKrotkiego, x: Math.min(x1 + szerokoscKrotkiego / 2, doPrawej - szerokoscKrotkiego / 2) };

    return {
      odcinki: suma.map((s) => ({ x1: os.doPx(Math.min(s.x1, os.L)), x2: os.doPx(Math.min(s.x2, os.L)), h1: s.q1 * skala, h2: s.q2 * skala })),
      yBaza: yBazy(nr), tor, opis, wartosc: tekst, y, ...podpis,
    };
  }
}

const cieplejszaStrona = (o: Extract<Obciazenie, { rodzaj: 'temperatura' }>, rzut: Rzut): string => (rzut === 'gory'
  ? (o.roznica < 0 ? 'tył cieplejszy' : 'przód cieplejszy')
  : o.roznica < 0 ? 'dół cieplejszy' : 'góra cieplejsza');

const najwiekszaWartosc = (o: Obciazenie): number =>
  ('x1' in o ? Math.max(Math.abs(wartosc(o, 'poczatek')), Math.abs(wartosc(o, 'koniec'))) : Math.abs(wartosc(o, 'cala')));

function przesunWDol(u: Uklad, dy: number): Uklad {
  const punkt = <T extends { y: number }>(v: T): T => ({ ...v, y: v.y + dy });

  return {
    ...u,
    yGora: u.yGora + dy,
    yDol: u.yDol + dy,
    pasma: u.pasma.map((v) => ({ ...v, yBaza: v.yBaza + dy })),
    razem: u.razem && { ...punkt(u.razem), yBaza: u.razem.yBaza + dy },
    punktowe: u.punktowe.map((v) => ({ ...v, kotwica: punkt(v.kotwica), strzalki: v.strzalki.map((s) => ({ ...s, yOd: s.yOd + dy, yDo: s.yDo + dy })) })),
    podpisy: u.podpisy.map((v) => ({ ...punkt(v), drogaOdRysunku: v.drogaOdRysunku?.map(punkt) ?? null })),
  };
}

export const promienMomentu = (hBelki: number): number => Math.min(hBelki / 2 + 5, 22);

/** Dwie bliskie siły dzielą się polem chwytania w połowie odległości. */
function zwezPolaChwytania(strzalki: Strzalka[]): void {
  const odLewej = [...strzalki].sort((a, b) => a.x - b.x);
  odLewej.forEach((s, i) => {
    const lewa = odLewej[i - 1];
    const prawa = odLewej[i + 1];
    s.polOd = lewa && lewa.x < s.x ? (lewa.x + s.x) / 2 : -Infinity;
    s.polDo = prawa && prawa.x > s.x ? (prawa.x + s.x) / 2 : Infinity;
  });
}

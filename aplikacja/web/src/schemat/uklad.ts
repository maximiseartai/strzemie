/** Rozmieszczenie rysunku w pikselach. Czysta funkcja projektu, osi i wysokości okna. */
import { geometriaPrzekroju, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { bezPodpisu } from '../dane/edycja.ts';
import { liczba, zJednostka } from '../format.ts';
import type { OsX } from '../os-x.ts';
import type { Rzut } from '@strzemie/edycja/kierunki';
import { PISMO, PLYTKA, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { wartosc, type KtoraWartosc } from './gest.ts';

const WYS_PODPISU = PLYTKA.wysokosc;

export interface Pasmo {
  o: Extract<Obciazenie, { x1: number }>;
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
  /** Od podpisu do rysunku, gdy podpis stoi w rzędzie u góry. */
  linia: { x: number; y: number } | null;
}

export interface Uklad {
  wysokosc: number;
  yGora: number;
  yDol: number;
  pasma: Pasmo[];
  punktowe: Punktowe[];
  podpisy: PodpisObciazenia[];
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

const skroc = (nazwa: string): string => (nazwa.length > 20 ? `${nazwa.slice(0, 19).trimEnd()}…` : nazwa);

const szerokoscPodpisu = (nazwa: string | null, tekst: string, dopisek: string | null): number =>
  Math.ceil([nazwa, tekst, dopisek].reduce((s, t) => (t ? s + szerokoscTekstu(t, PISMO) + 5 : s), 0) + 9);

/** Wysokość całego schematu i jego części, px. Zależy tylko od okna, więc wykresy pod nim nie skaczą. */
export function wymiarySchematu(szerokosc: number, wysokie: boolean) {
  if (szerokosc < 560) return { wysokosc: 144, pod: 36, maxBelki: 40, strzalka: [24, 44], tor: 20, pasma: 36 } as const;
  return wysokie
    ? { wysokosc: 192, pod: 36, maxBelki: 64, strzalka: [28, 64], tor: 22, pasma: 54 } as const
    : { wysokosc: 160, pod: 35, maxBelki: 52, strzalka: [24, 48], tor: 20, pasma: 40 } as const;
}

/** Pochylenie strzałki w rzucie, stopnie. */
const skos = (o: Obciazenie): number => ('pochylenie' in o ? o.pochylenie ?? 0 : 0);
/** Najdłuższa strzałka wzdłuż belki. Przed początkiem belki jest miejsce tylko na taką. */
const NAJDLUZSZA_WZDLUZ = 36;

/** @param p belka już widziana z tej strony, więc obciążenia mają swoje składowe */
export function policzUklad(p: Projekt, os: OsX, wysokie: boolean, aktywne: Aktywne | null, rzut: Rzut = 'boku'): Uklad {
  const wymiary = wymiarySchematu(os.szerokosc, wysokie);
  const pxNaMetr = os.doPx(1) - os.doPx(0);
  const { od: zOd, do: zDo } = geometriaPrzekroju(p.przekroj).szerokoscCalkowita;
  const hNaturalna = ((rzut === 'boku' ? p.przekroj.h : zDo - zOd) / 1000) * pxNaMetr;
  const hBelki = Math.min(Math.max(hNaturalna, 32), wymiary.maxBelki);

  // Podpisy w rzędzie u góry: siły, momenty, pojazdy, temperatura i odcinki za krótkie na własny podpis.
  const maxQ = Math.max(...p.obciazenia.map((o) => ('x1' in o ? Math.max(Math.abs(wartosc(o, 'poczatek')), Math.abs(wartosc(o, 'koniec'))) : 0)), 1e-9);
  const odcinki = p.obciazenia.filter((o) => 'x1' in o);
  const tory = przydzielTory(odcinki);
  const ileTorow = Math.max(...tory, -1) + 1;
  const opisane = bezPodpisu(p.obciazenia);
  const surowe = p.obciazenia.filter((o) => !opisane.has(o.id)).flatMap((o) => podpisyObciazenia(o, os, aktywne, rzut));
  const rzedy = rozlozWRzedach(surowe.filter((s) => !s.wPasmie), os.szerokosc);

  // Każdy dodatkowy rząd podpisów zabiera miejsce strzałkom i pasmom, a nie belce.
  const maxStrzalka = wymiary.strzalka[1] - Math.max(rzedy.length - 1, 0) * WYS_PODPISU;
  const tor = Math.min(wymiary.tor, Math.min(wymiary.pasma, maxStrzalka) / Math.max(ileTorow, 1));
  // Położenie belki nie zależy od obciążeń, więc dodanie siły jej nie przesuwa.
  const luz = Math.max(wymiary.wysokosc - (1 + WYS_PODPISU + 3 + wymiary.strzalka[1] + hBelki + wymiary.pod), 0);
  const yDol = wymiary.wysokosc - wymiary.pod - luz / 2;
  const yGora = yDol - hBelki;
  const yRzedu = (r: number) => yGora - maxStrzalka - 3 - WYS_PODPISU / 2 - r * WYS_PODPISU;

  const pasma: Pasmo[] = odcinki.map((o, i) => {
    const [w1, w2] = [wartosc(o, 'poczatek'), wartosc(o, 'koniec')];
    const max = Math.max(Math.abs(w1), Math.abs(w2));
    const h = (tor - 2) * (0.6 + 0.4 * (max / maxQ));
    return {
      o,
      x1: os.doPx(Math.min(o.x1, os.L)),
      x2: os.doPx(Math.min(o.x2, os.L)),
      yBaza: yGora - tory[i]! * tor - 1,
      tor,
      h1: max === 0 ? 0 : (h * w1) / max,
      h2: max === 0 ? 0 : (h * w2) / max,
      wzdluz: Math.abs(skos(o)) > 45 ? (skos(o) * (w1 + w2) < 0 ? -1 : 1) : 0,
    };
  });

  const maxSila = Math.max(...p.obciazenia.flatMap((o) => (o.rodzaj === 'sila' ? [Math.abs(o.P)] : o.rodzaj === 'pojazd' ? o.osie.map((v) => v.P) : [])), 1e-9);
  // Najkrótsza strzałka wystaje nad obciążenia rozłożone, żeby było za co chwycić.
  const minStrzalka = Math.min(Math.max(wymiary.strzalka[0], ileTorow * tor + 8), maxStrzalka - 2);
  const dlugosc = (P: number) => minStrzalka + (maxStrzalka - minStrzalka) * (Math.abs(P) / maxSila);
  const punktowe = p.obciazenia.flatMap((o): Punktowe[] => ('x1' in o ? [] : [rysunekPunktowy(o)]));
  function rysunekPunktowy(o: Punktowe['o']): Punktowe {
    const yOsi = (yGora + yDol) / 2;
    if (o.rodzaj === 'temperatura') return { o, strzalki: [], kotwica: { x: os.doPx(os.L), y: o.roznica < 0 ? yDol : yGora } };
    if (o.rodzaj === 'moment') return { o, strzalki: [], kotwica: { x: os.doPx(o.x), y: yOsi - promienMomentu(hBelki) } };
    if (o.rodzaj === 'skrecajacy') return { o, strzalki: [], kotwica: { x: os.doPx(o.x), y: yGora - 5 } };
    const strzalka = (x: number, P: number, d: number): Strzalka => ({
      x: os.doPx(x), xOd: os.doPx(x), yOd: P < 0 ? yGora - 1 : yGora - d, yDo: P < 0 ? yGora - d : yGora - 1, polOd: 0, polDo: 0,
    });
    if (o.rodzaj === 'sila' && Math.abs(skos(o)) > 85) {
      // Siła wzdłuż belki leży w jej osi. Gdy przed nią nie ma miejsca, wychodzi z belki, zamiast w nią wchodzić.
      const kier = skos(o) * o.P < 0 ? -1 : 1;
      const d = Math.min(dlugosc(o.P), NAJDLUZSZA_WZDLUZ);
      const x = os.doPx(o.x);
      const ogon = x - kier * d;
      const zmiescisie = ogon > 2 && ogon < os.szerokosc - 2;
      const [xOd, xDo] = zmiescisie ? [ogon, x] : [x, x + kier * d];
      return { o, strzalki: [{ x: xDo, xOd, yOd: yOsi, yDo: yOsi, polOd: 0, polDo: 0 }], kotwica: { x: (xOd + xDo) / 2, y: yOsi - 6 } };
    }
    if (o.rodzaj === 'sila' && skos(o) !== 0) {
      const d = dlugosc(o.P);
      const s = strzalka(o.x, o.P, d);
      const dx = Math.min(d * Math.tan((Math.min(Math.abs(skos(o)), 60) * Math.PI) / 180), NAJDLUZSZA_WZDLUZ) * Math.sign(skos(o)) * (o.P < 0 ? -1 : 1);
      // Grot siły w górę jest daleko od belki, więc przesuwa się on, a nie miejsce na belce.
      const pochylona = o.P < 0 ? { ...s, x: s.x + dx, xOd: s.x } : { ...s, xOd: s.x - dx };
      return { o, strzalki: [pochylona], kotwica: { x: o.P < 0 ? pochylona.x : pochylona.xOd, y: yGora - d } };
    }
    if (o.rodzaj === 'sila') return { o, strzalki: [strzalka(o.x, o.P, dlugosc(o.P))], kotwica: { x: os.doPx(o.x), y: yGora - dlugosc(o.P) } };
    const d = dlugosc(Math.max(...o.osie.map((v) => v.P)));
    const strzalki = o.osie.map((v) => strzalka(o.x + v.dx, v.P, d));
    return { o, strzalki, kotwica: { x: (strzalki[0]!.x + strzalki.at(-1)!.x) / 2, y: yGora - d } };
  }
  zwezPolaChwytania(punktowe.flatMap((s) => s.strzalki));

  const podpisy: PodpisObciazenia[] = [];
  rzedy.forEach((rzad, r) => {
    const x = rozsun(
      rzad.map((s) => ({ srodek: s.kotwica, rozmiar: s.szerokosc, waga: s.aktywny ? 1000 : 1 })),
      2, os.szerokosc - 2, 4,
    );
    rzad.forEach((s, i) => {
      const cel = punktowe.find((v) => v.o.id === s.id)?.kotwica;
      const pasmo = pasma.find((v) => v.o.id === s.id);
      podpisy.push({
        ...s, x: x[i]!, y: yRzedu(r),
        linia: { x: cel?.x ?? s.kotwica, y: cel?.y ?? pasmo!.yBaza - tor + 2 },
      });
    });
  });

  // Podpis na paśmie omija strzałki, linie podpisów i podpisy innych pasm. Najpierw stają te, które mają najmniej miejsca.
  const linieSil = punktowe
    .flatMap((s) => (s.strzalki.length ? s.strzalki.map((v) => v.x) : [s.kotwica.x]))
    .map((x) => ({ od: x - 6, do: x + 6 }));
  const innePodpisy: { od: number; do: number; y: number }[] = [];
  const naPasmach = surowe
    .filter((v) => v.wPasmie)
    // Na niskich torach nazwy nie mieszczą się obok siebie, zostają same wartości.
    .map((s) => (tor >= 14 || !s.nazwa ? s : { ...s, nazwa: null, szerokosc: szerokoscPodpisu(null, s.wartosc, s.dopisek) }))
    .map((s) => ({ s, pasmo: pasma.find((v) => v.o.id === s.id)! }))
    .sort((a, b) => (a.pasmo.x2 - a.pasmo.x1 - a.s.szerokosc) - (b.pasmo.x2 - b.pasmo.x1 - b.s.szerokosc));
  for (const { s, pasmo } of naPasmach) {
    const y = pasmo.yBaza - tor / 2;
    const obok = innePodpisy.filter((z) => Math.abs(z.y - y) < WYS_PODPISU);
    const [od, doo] = [pasmo.x1 + 3, pasmo.x2 - 3];
    // Gdy nie da się ominąć wszystkiego, podpis może przykryć strzałkę, ale nie inny podpis.
    const x = wolneMiejsce(s.kotwica, s.szerokosc, od, doo, [...linieSil, ...obok])
      ?? wolneMiejsce(s.kotwica, s.szerokosc, od, doo, obok)
      ?? s.kotwica;
    innePodpisy.push({ od: x - s.szerokosc / 2 - 3, do: x + s.szerokosc / 2 + 3, y });
    podpisy.push({ ...s, x, y, linia: null });
  }

  return {
    wysokosc: wymiary.wysokosc, yGora, yDol, pasma, punktowe,
    podpisy: podpisy.sort((a, b) => kolejnosc(p, a) - kolejnosc(p, b)),
  };
}

export const promienMomentu = (hBelki: number): number => Math.min(hBelki / 2 + 5, 22);

const kolejnosc = (p: Projekt, s: PodpisObciazenia): number =>
  p.obciazenia.findIndex((o) => o.id === s.id) * 2 + (s.ktora === 'koniec' ? 1 : 0);

/** Każde obciążenie rozłożone dostaje najniższy tor, na którym z nikim się nie pokrywa. */
function przydzielTory(odcinki: readonly { x1: number; x2: number }[]): number[] {
  const tory: number[] = [];
  odcinki.forEach((o, i) => {
    const zajete = new Set(odcinki.slice(0, i).flatMap((v, k) => (v.x1 < o.x2 && o.x1 < v.x2 ? [tory[k]!] : [])));
    let tor = 0;
    while (zajete.has(tor)) tor++;
    tory.push(tor);
  });
  return tory;
}

interface SurowyPodpis {
  id: string;
  ktora: KtoraWartosc;
  nazwa: string | null;
  wartosc: string;
  dopisek: string | null;
  kotwica: number;
  szerokosc: number;
  wPasmie: boolean;
  aktywny: boolean;
}

function podpisyObciazenia(o: Obciazenie, os: OsX, aktywne: Aktywne | null, rzut: Rzut): SurowyPodpis[] {
  const nazwa = skroc(o.nazwa);
  const podpis = (ktora: KtoraWartosc, kotwica: number, zNazwa: boolean): SurowyPodpis => {
    const aktywny = aktywne?.id === o.id && aktywne.ktora === ktora;
    const dopisek = aktywny && aktywne.dopisek ? aktywne.dopisek : null;
    const tekst = tekstWartosci(o, ktora);
    const n = zNazwa && !dopisek ? nazwa : null;
    return { id: o.id, ktora, nazwa: n, wartosc: tekst, dopisek, kotwica, szerokosc: szerokoscPodpisu(n, tekst, dopisek), wPasmie: false, aktywny };
  };
  if (!('x1' in o)) {
    if (o.rodzaj === 'temperatura') {
      const s = podpis('cala', os.doPx(os.L) - 40, false);
      const strona = rzut === 'gory' ? (o.roznica < 0 ? 'tył cieplejszy' : 'przód cieplejszy') : o.roznica < 0 ? 'dół cieplejszy' : 'góra cieplejsza';
      return [{ ...s, nazwa: strona, szerokosc: szerokoscPodpisu(strona, s.wartosc, null) }];
    }
    const x = o.rodzaj === 'pojazd' ? o.x + Math.max(...o.osie.map((v) => v.dx)) / 2 : o.x;
    return [podpis('cala', os.doPx(x), true)];
  }
  const [x1, x2] = [os.doPx(Math.min(o.x1, os.L)), os.doPx(Math.min(o.x2, os.L))];
  const miejsce = x2 - x1 - 6;
  if (wartosc(o, 'poczatek') === wartosc(o, 'koniec')) {
    const pelny = podpis('cala', (x1 + x2) / 2, true);
    const s = pelny.szerokosc + 20 <= miejsce ? pelny : podpis('cala', (x1 + x2) / 2, false);
    return [{ ...s, wPasmie: s.szerokosc <= miejsce }];
  }
  const [a, b] = [podpis('poczatek', x1, false), podpis('koniec', x2, false)];
  const wPasmie = a.szerokosc + b.szerokosc + 8 <= miejsce;
  return wPasmie
    ? [{ ...a, kotwica: x1 + 3 + a.szerokosc / 2, wPasmie }, { ...b, kotwica: x2 - 3 - b.szerokosc / 2, wPasmie }]
    : [a, b];
}

/**
 * Jeden rząd z nazwami, a gdy się nie mieszczą, bez nazw. Gdy i to za dużo, kilka rzędów na przemian. Czego nie zmieszczą trzy rzędy, tego nie
 * podpisujemy, bo podpis wyszedłby poza ekran. Zostają wtedy co drugi, co trzeci i tak dalej, a ten, który ktoś właśnie przesuwa, zawsze.
 */
function rozlozWRzedach(podpisy: SurowyPodpis[], szerokosc: number): SurowyPodpis[][] {
  if (podpisy.length === 0) return [];
  const suma = (s: SurowyPodpis[]) => s.reduce((v, x) => v + x.szerokosc + 4, 0);
  if (suma(podpisy) <= szerokosc * 0.8) return [podpisy];
  const krotkie = podpisy.map((s) => ({ ...s, nazwa: null, szerokosc: szerokoscPodpisu(null, s.wartosc, s.dopisek) }));
  const wszystkie = krotkie.sort((a, b) => a.kotwica - b.kotwica);
  let odLewej = wszystkie;
  // Rzędy dostają podpisy na przemian, więc jeden może być szerszy od drugiego.
  for (let co = 2; suma(odLewej) > NAJWIECEJ_RZEDOW * (szerokosc - 8) * 0.9 && co <= wszystkie.length; co++) odLewej = wszystkie.filter((s, i) => i % co === 0 || s.aktywny);
  const ile = Math.min(Math.ceil(suma(odLewej) / (szerokosc - 8)), NAJWIECEJ_RZEDOW);
  return Array.from({ length: ile }, (_, r) => odLewej.filter((_s, i) => i % ile === r));
}

const NAJWIECEJ_RZEDOW = 3;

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

/** Najbliższe pożądanemu miejsce, w którym podpis o tej szerokości na nic nie nachodzi. null, gdy takiego nie ma. */
export function wolneMiejsce(
  srodek: number, szerokosc: number, od: number, doo: number, zajete: readonly { od: number; do: number }[],
): number | null {
  const [min, max] = [od + szerokosc / 2, doo - szerokosc / 2];
  if (min > max) return null;
  const wZakresie = (x: number) => Math.min(Math.max(x, min), max);
  const kandydaci = [srodek, ...zajete.flatMap((z) => [z.od - szerokosc / 2, z.do + szerokosc / 2])]
    .map(wZakresie)
    .sort((a, b) => Math.abs(a - srodek) - Math.abs(b - srodek));
  const wolny = (x: number) => zajete.every((z) => x + szerokosc / 2 <= z.od + 0.01 || x - szerokosc / 2 >= z.do - 0.01);
  return kandydaci.find(wolny) ?? null;
}

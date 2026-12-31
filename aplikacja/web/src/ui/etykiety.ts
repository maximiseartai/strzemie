import { wymagane } from '@strzemie/silnik/krotki';

/** Podpisy na rysunkach: rozmiar, szerokość tekstu i rozsuwanie. */

/** Pismo rysunków, px. To `--t-1` z tokenów, a kod musi je znać, żeby policzyć miejsce. */
export const PISMO = 14;

export const PISMO_TRESCI = 16;

/** Tło pod liczbą na rysunku. Promień to `--r`. */
export const PLYTKA = { wysokosc: 18, promien: 6 } as const;

export interface PoleTekstu { x0: number; y0: number; x1: number; y1: number }

export const poleNachodzi = (a: PoleTekstu, b: PoleTekstu): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

export interface Podpis {
  /** Miejsce, w którym podpis chciałby stać, px. */
  srodek: number;
  rozmiar: number;
  /** Cięższy podpis mniej się odsuwa. Domyślnie 1. */
  waga?: number;
}

interface Grupa {
  od: number;
  rozmiar: number;
  waga: number;
  /** Suma waga · (pożądany początek grupy), z której wynika jej najlepsze miejsce. */
  suma: number;
  indeksy: number[];
}

/**
 * Rozsuwa podpisy na jednej osi tak, żeby się nie nakładały i jak najmniej odeszły od swoich miejsc.
 * Zwraca środki w kolejności wejścia. Gdy wszystkie razem nie mieszczą się w zakresie, wychodzą poza `koniec`.
 */
export function rozsun(podpisy: readonly Podpis[], poczatek: number, koniec: number, odstep: number): number[] {
  const kolejnosc = podpisy.map((_, i) => i).sort((a, b) => wymagane(podpisy[a], 'podpis').srodek - wymagane(podpisy[b], 'podpis').srodek || a - b);
  const miejsce = (g: Grupa) => Math.max(Math.min(g.suma / g.waga, koniec - g.rozmiar), poczatek);
  const grupy: Grupa[] = [];

  for (const i of kolejnosc) {
    const { srodek, rozmiar, waga = 1 } = wymagane(podpisy[i], 'podpis');
    let g: Grupa = { od: 0, rozmiar, waga, suma: waga * (srodek - rozmiar / 2), indeksy: [i] };
    g.od = miejsce(g);

    for (let p = grupy.at(-1); p && p.od + p.rozmiar + odstep > g.od; p = grupy.at(-1)) {
      grupy.pop();
      const przesuniecie = p.rozmiar + odstep;
      g = {
        od: 0,
        rozmiar: przesuniecie + g.rozmiar,
        waga: p.waga + g.waga,
        suma: p.suma + g.suma - g.waga * przesuniecie,
        indeksy: [...p.indeksy, ...g.indeksy],
      };
      g.od = miejsce(g);
    }

    grupy.push(g);
  }

  const wynik = podpisy.map((p) => p.srodek);

  for (const g of grupy) {
    let x = g.od;

    for (const i of g.indeksy) {
      const { rozmiar } = wymagane(podpisy[i], 'podpis');
      wynik[i] = x + rozmiar / 2;
      x += rozmiar + odstep;
    }
  }

  return wynik;
}

/**
 * Szerokość tekstu w kroju wąskim z cyframi tabelarycznymi, px. Szacunek z szerokości znaków zmierzonych w przeglądarce,
 * z lekkim zapasem. Nie zależy od tego, czy krój już się wczytał, więc podpisy nie skaczą po starcie.
 */
export function szerokoscTekstu(tekst: string, pismo: number): number {
  let em = 0;

  for (const z of tekst) {
    if (z >= '0' && z <= '9') em += 0.555;
    else if (z === ',' || z === '.' || z === ' ' || z === 'i' || z === 'l' || z === 'j') em += 0.24;
    else if (z === '\u202f') em += 0.13;
    else if (z === 'm' || z === 'w' || z === 'W' || z === 'M') em += 0.8;
    else if (z >= 'A' && z <= 'Z') em += 0.6;
    else em += 0.5;
  }

  return em * pismo;
}

export interface PodpisWMiejscu {
  x: number;
  y: number;
  tekst: string;
  kotwica: 'start' | 'middle' | 'end';
}

export function poleTekstu({ x, y, tekst, kotwica }: PodpisWMiejscu): PoleTekstu {
  const szer = szerokoscTekstu(tekst, PISMO);
  const x0 = kotwica === 'start' ? x : kotwica === 'end' ? x - szer : x - szer / 2;

  return { x0: x0 - 2, x1: x0 + szer + 2, y0: y - 12, y1: y + 3 };
}

interface DoRozstawienia<P> {
  podpis: P;
  waga: number;
}

const WIERSZ_PX = 15;

const MIEDZY_PODPISAMI_PX = 6;

const NAJDALEJ_PX = 26;

export function rozstawPodpisy<P extends PodpisWMiejscu>(podpisy: readonly DoRozstawienia<P>[]): ReadonlyMap<P, P> {
  const wPoziomie = podpisy.map(({ podpis, waga }) => {
    const rozmiar = szerokoscTekstu(podpis.tekst, PISMO);

    return { podpis, waga, rozmiar, srodek: podpis.kotwica === 'start' ? podpis.x + rozmiar / 2 : podpis.kotwica === 'end' ? podpis.x - rozmiar / 2 : podpis.x };
  });

  let grupy = wPoziomie.map((p) => ({ podpisy: [p], srodki: [p.srodek] }));

  type Wiersz = (typeof grupy)[number];

  const nachodza = (a: Wiersz, b: Wiersz): boolean => a.podpisy.some((p, i) => b.podpisy.some((r, j) =>
    Math.abs(p.podpis.y - r.podpis.y) < WIERSZ_PX && Math.abs(wymagane(a.srodki[i], 'środek') - wymagane(b.srodki[j], 'środek')) < (p.rozmiar + r.rozmiar) / 2 + MIEDZY_PODPISAMI_PX - 1e-6));

  for (;;) {
    const a = grupy.find((g, i) => grupy.some((h, j) => j > i && nachodza(g, h)));

    if (!a) break;
    const b = wymagane(grupy.find((h) => h !== a && nachodza(a, h)), 'grupa');
    const razem = [...a.podpisy, ...b.podpisy];
    const srodki = rozsun(razem, -Infinity, Infinity, MIEDZY_PODPISAMI_PX);
    const zaDaleko = srodki.some((x, i) => Math.abs(x - wymagane(razem[i], 'suma').srodek) > NAJDALEJ_PX);
    const najmniejszy = razem.reduce((m, p) => (p.waga < m.waga ? p : m));
    const nowe = zaDaleko ? razem.flatMap((p) => (p === najmniejszy ? [] : [{ podpisy: [p], srodki: [p.srodek] }])) : [{ podpisy: razem, srodki }];
    grupy = [...grupy.filter((g) => g !== a && g !== b), ...nowe];
  }

  return new Map(grupy.flatMap((g) => g.podpisy.map((p, i): [P, P] => [p.podpis, g.podpisy.length > 1 ? { ...p.podpis, x: wymagane(g.srodki[i], 'środek'), kotwica: 'middle' } : p.podpis])));
}

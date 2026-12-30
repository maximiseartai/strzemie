/**
 * Przegub, łyżwa i teleskop w ruchu. Po pęknięciu trzymają części razem i puszczają tylko to, co puszczały w statyce: przegub obrót, łyżwa ruch
 * w poprzek, teleskop wzdłuż. Połączenie nie jest sprężyną, tylko więzem na prędkości obu części, więc nie drga i nie dodaje energii.
 * Między czołami części jest szczelina. Gdy się zamknie, krawędzie opierają się o siebie i dalej części obracają się już razem.
 */
import { zaokraglijX, type Model } from '../model.ts';
import { trzyma, zamocowana, type Podpora, type PrzegubBelki } from '../podpory.ts';
import type { Stan } from './zlacze.ts';

/**
 * Szczelina w połączeniu względem wysokości belki: łyżwa ma w niej płyty i rolki, przegub tylko sworzeń. Tak samo szeroką rysuje scena.
 * W bardzo smukłej belce węższej od 1/240 długości nie byłoby widać, gdy cała belka mieści się w kadrze.
 */
const SZEROKOSC = { lyzwa: 0.24, przegub: 0.09, teleskop: 0.2 } as const;
const NAJWEZSZA = 1 / 240;

/** Beton kończy się przed osią połączenia i zaczyna za nią, m. */
export function szczelina({ geometria: { h }, projekt: { belka: { dlugosc: L, przeguby = [] } } }: Pick<Model, 'geometria' | 'projekt'>, { x, zwalnia: z }: PrzegubBelki): { od: number; do: number } {
  // Między dwoma połączeniami i przed końcem belki zawsze zostaje trochę betonu.
  const obok = Math.min(...[0, L, ...przeguby.map((g) => g.x)].map((v) => Math.abs(v - x)).filter((v) => v > 1e-6));
  const pol = Math.min(Math.max((SZEROKOSC[z.pion ? 'lyzwa' : z.obrot ? 'przegub' : 'teleskop'] * h) / 1000, NAJWEZSZA * L) / 2, 0.3 * obok);
  return { od: x - pol, do: x + pol };
}

export const polaczeniaBelki = ({ projekt: { belka } }: Model): PrzegubBelki[] =>
  (belka.przeguby ?? []).map((g) => ({ ...g, x: zaokraglijX(g.x) })).filter((g) => g.x > 0 && g.x < zaokraglijX(belka.dlugosc)).sort((a, b) => a.x - b.x);

/** Podpora, która nie daje się belce obrócić, a w pionie ją puszcza. Jej wózek jedzie razem z belką. */
export const lyzwa = (p: Pick<Podpora, 'wiezy'>): boolean => zamocowana(p) && !trzyma(p.wiezy.pion);

/** Łyżwa, która prowadzi część od `odX` do `doX`. Pęknięcie w samej łyżwie zostawia ją części po lewej, a na końcu belki nikomu. */
export function prowadnica({ projekt: { belka } }: Model, pekniecia: readonly { x: number }[], { odX, doX }: { odX: number; doX: number }): Podpora | undefined {
  const L = zaokraglijX(belka.dlugosc);
  return belka.podpory.find((p) => {
    const x = zaokraglijX(p.x);
    if (!lyzwa(p) || x < odX - 1e-6 || x > doX + 1e-6) return false;
    const pekla = pekniecia.some((q) => Math.abs(q.x - x) < 1e-6);
    return !pekla || (x > 0 && x < L && x > odX + 1e-6);
  });
}

/** O tyle części w połączeniu przesuwnym mogą się rozsunąć, zanim zatrzyma je trzpień, względem wysokości belki. */
const WYSUNIECIE = 0.35;
/** Ułamek błędu położenia usuwany w jednym kroku i największa prędkość, z jaką go usuwamy, m/s i rad/s. */
const POPRAWKA = 0.05;
const NAJSZYBCIEJ = 0.05;
/** Tarcie w sworzniu, 1/s. Bez niego części zawieszone na przegubie bujałyby się bez końca. */
const TARCIE_SWORZNIA = 1.2;

/** To, co wiadomo o połączeniu, zanim części ruszą. Kotwy to ten sam punkt widziany z każdej z nich, razem z jej wygięciem, więc na obrazie nigdy się nie rozchodzą. */
export interface DanePolaczenia {
  id: string;
  x: number;
  zwalnia: PrzegubBelki['zwalnia'];
  lewa: number;
  prawa: number;
  /** Połowa szczeliny po lewej i po prawej, m. */
  luz: [number, number];
  a: { x: number; y: number };
  b: { x: number; y: number };
  h: number;
}

export interface Polaczenie extends DanePolaczenia {
  /** Różnica obrotów części i odległość kotew na początku, wzdłuż i w poprzek. Belka jest już wtedy ugięta, a części mają się tylko nie rozejść dalej. */
  kat: number;
  start: [number, number];
  /** O ile dolne i górne krawędzie zachodzą na siebie już na początku, bo tak wygięła się belka w próbie. */
  zachodza: [number, number];
  /** Impulsy więzów w tym kroku i krok wcześniej. */
  l: Float64Array;
  przedtem: Float64Array;
  /** Dla każdego więzu po kolei: kierunek x i y, ramię na lewej i na prawej części, zadana prędkość. */
  w: Float64Array;
  czynne: Uint8Array;
  /** Czynne więzy po kolei i to, jak impuls w jednym zmienia prędkość w drugim. */
  nr: Int8Array;
  ile: number;
  A: Float64Array;
  /** Rozkład Choleskiego tej macierzy i dla których więzów jest policzony (bity). Zwykle w całym kroku ten sam. */
  L: Float64Array;
  rozlozone: number;
}

/** Odwrotności mas. Zero = część nie rusza się w tym kierunku. */
export interface Lekkosc {
  x: Float64Array;
  y: Float64Array;
  j: Float64Array;
}

/** Mniejszych różnic prędkości, m/s, nie ma już po co uzgadniać: przez cały pokaz dałyby setne części milimetra. */
export const UZGODNIONE = 1e-5;

/** Trzy pierwsze więzy trzymają w obie strony, pozostałe tylko pchają: opór na końcu wysunięcia i docisk dolnych i górnych krawędzi. */
const [WZDLUZ, WPOPRZEK, OBROT, WYSUW, DOL, GORA] = [0, 1, 2, 3, 4, 5];
const WIEZOW = 6;
const POL = 5;

const naCzesci = (s: Stan, i: number, x: number, y: number): [number, number] =>
  [s.x[i]! + s.c[i]! * (x - s.cx[i]!) - s.s[i]! * (y - s.cy[i]!), s.y[i]! + s.s[i]! * (x - s.cx[i]!) + s.c[i]! * (y - s.cy[i]!)];

export function nowePolaczenie(dane: DanePolaczenia, s: Stan): Polaczenie {
  const { lewa, prawa, a, b, luz, h } = dane;
  const odleglosc = ([px, py]: [number, number], [qx, qy]: [number, number]): [number, number] =>
    [(qx - px) * s.c[lewa]! + (qy - py) * s.s[lewa]!, -(qx - px) * s.s[lewa]! + (qy - py) * s.c[lewa]!];
  const przerwa = (dy: number) => Math.min(0, odleglosc(naCzesci(s, lewa, a.x - luz[0], a.y + dy), naCzesci(s, prawa, b.x + luz[1], b.y + dy))[0]);
  return {
    ...dane, kat: s.th[prawa]! - s.th[lewa]!, start: odleglosc(naCzesci(s, lewa, a.x, a.y), naCzesci(s, prawa, b.x, b.y)), zachodza: [przerwa(-a.y), przerwa(h - a.y)],
    l: new Float64Array(WIEZOW), przedtem: new Float64Array(WIEZOW), w: new Float64Array(WIEZOW * POL), czynne: new Uint8Array(WIEZOW),
    nr: new Int8Array(WIEZOW), ile: 0, A: new Float64Array(WIEZOW * WIEZOW), L: new Float64Array(WIEZOW * WIEZOW), rozlozone: 0,
  };
}

/**
 * Siła, od której zaczynamy następny krok: ta, która trwa. Uderzenie to jeden krok z ogromnym impulsem, a powtórzony w następnym
 * odbiłby części od siebie.
 */
export const trwaly = (ostatni: number, przedtem: number): number =>
  (ostatni * przedtem <= 0 ? 0 : Math.abs(ostatni) < Math.abs(przedtem) ? ostatni : przedtem);

function dodajImpuls(p: Polaczenie, s: Stan, m: Lekkosc, k: number, dl: number): void {
  const { lewa: a, prawa: b, w } = p;
  const o = k * POL;
  s.vx[a]! -= dl * w[o]! * m.x[a]!;
  s.vy[a]! -= dl * w[o + 1]! * m.y[a]!;
  s.om[a]! -= dl * w[o + 2]! * m.j[a]!;
  s.vx[b]! += dl * w[o]! * m.x[b]!;
  s.vy[b]! += dl * w[o + 1]! * m.y[b]!;
  s.om[b]! += dl * w[o + 3]! * m.j[b]!;
}

/** Włącza więz: kierunek (x, y), punkt, w którym działa, i prędkość, jaką części mają mieć względem siebie. */
function wlacz(p: Polaczenie, s: Stan, k: number, x: number, y: number, px: number, py: number, predkosc: number): void {
  const { lewa: a, prawa: b, w } = p;
  const o = k * POL;
  w[o] = x;
  w[o + 1] = y;
  w[o + 2] = (px - s.x[a]!) * y - (py - s.y[a]!) * x;
  w[o + 3] = (px - s.x[b]!) * y - (py - s.y[b]!) * x;
  w[o + 4] = predkosc;
  p.czynne[k] = 1;
}

/** Prędkość, która cofa błąd położenia. */
const wroc = (blad: number, dt: number): number => Math.min(Math.max((-POPRAWKA * blad) / dt, -NAJSZYBCIEJ), NAJSZYBCIEJ);

/** Kierunki, ramiona i zadane prędkości na ten krok, a na start impulsy z poprzedniego, bo prawie się nie zmieniają. */
export function przygotujPolaczenie(p: Polaczenie, s: Stan, m: Lekkosc, dt: number): void {
  const { lewa: a, prawa: b, w, zwalnia: z, czynne, nr, A } = p;
  const [ca, sa] = [s.c[a]!, s.s[a]!];
  const [ax, ay] = naCzesci(s, a, p.a.x, p.a.y);
  const [bx, by] = naCzesci(s, b, p.b.x, p.b.y);
  const wzdluz = (bx - ax) * ca + (by - ay) * sa - p.start[0];
  const wPoprzek = -(bx - ax) * sa + (by - ay) * ca;
  czynne.fill(0);
  if (!z.wzdluz) wlacz(p, s, WZDLUZ, ca, sa, bx, by, wroc(wzdluz, dt));
  if (!z.pion) wlacz(p, s, WPOPRZEK, -sa, ca, bx, by, wroc(wPoprzek - p.start[1], dt));
  if (!z.obrot) {
    wlacz(p, s, OBROT, 0, 0, 0, 0, wroc(s.th[b]! - s.th[a]! - p.kat, dt));
    w[OBROT * POL + 2] = w[OBROT * POL + 3] = 1;
  }
  if (z.wzdluz) {
    const zostalo = WYSUNIECIE * p.h - wzdluz;
    if (zostalo < 0.05 * p.h) wlacz(p, s, WYSUW, -ca, -sa, bx, by, zostalo >= 0 ? -zostalo / dt : wroc(zostalo, dt));
  }
  // Krawędzie stykają się tylko wtedy, gdy części są mniej więcej na tej samej wysokości.
  if ((z.obrot || z.wzdluz) && Math.abs(wPoprzek) < 0.8 * p.h && (Math.abs(s.th[b]! - s.th[a]!) * p.h > 0.8 * (p.luz[0] + p.luz[1]) || wzdluz < 0)) {
    for (let k = DOL; k <= GORA; k++) {
      const dy = (k === DOL ? 0 : p.h) - p.a.y;
      const [qx, qy] = naCzesci(s, a, p.a.x - p.luz[0], p.a.y + dy);
      const [rx, ry] = naCzesci(s, b, p.b.x + p.luz[1], p.b.y + dy);
      const przerwa = (rx - qx) * ca + (ry - qy) * sa - p.zachodza[k - DOL]!;
      if (przerwa < 0.5 * (p.luz[0] + p.luz[1])) wlacz(p, s, k, ca, sa, (qx + rx) / 2, (qy + ry) / 2, przerwa >= 0 ? -przerwa / dt : wroc(przerwa, dt));
    }
  }
  p.ile = 0;
  p.rozlozone = 0;
  for (let k = 0; k < WIEZOW; k++) {
    const o = k * POL;
    // Więz między częściami, których w tym kierunku nic nie ruszy, niczego nie zmienia.
    if (czynne[k] && w[o]! ** 2 * (m.x[a]! + m.x[b]!) + w[o + 1]! ** 2 * (m.y[a]! + m.y[b]!) + w[o + 2]! ** 2 * m.j[a]! + w[o + 3]! ** 2 * m.j[b]! > 1e-14) nr[p.ile++] = k;
    else czynne[k] = 0;
    const ostatni = p.l[k]!;
    p.l[k] = czynne[k] ? trwaly(ostatni, p.przedtem[k]!) : 0;
    p.przedtem[k] = ostatni;
    if (p.l[k] !== 0) dodajImpuls(p, s, m, k, p.l[k]!);
  }
  for (let i = 0; i < p.ile; i++) {
    for (let j = 0; j <= i; j++) {
      const [o, q] = [nr[i]! * POL, nr[j]! * POL];
      const v = w[o]! * w[q]! * (m.x[a]! + m.x[b]!) + w[o + 1]! * w[q + 1]! * (m.y[a]! + m.y[b]!) + w[o + 2]! * w[q + 2]! * m.j[a]! + w[o + 3]! * w[q + 3]! * m.j[b]!;
      A[i * WIEZOW + j] = A[j * WIEZOW + i] = v;
    }
    // Odrobina podatności: dwa więzy mówiące to samo dzielą się wtedy siłą, zamiast dzielić przez zero.
    A[i * WIEZOW + i]! *= 1 + 1e-6;
  }
  if (z.obrot && m.j[a]! + m.j[b]! > 0) {
    const L = (-(s.om[b]! - s.om[a]!) * Math.min(1, TARCIE_SWORZNIA * dt)) / (m.j[a]! + m.j[b]!);
    s.om[a]! -= L * m.j[a]!;
    s.om[b]! += L * m.j[b]!;
  }
}

const zmiana = new Float64Array(WIEZOW);
const brak = new Float64Array(WIEZOW);

/** Rozkład Choleskiego dla więzów z `wolne` (bity). Macierz jest dodatnia, a w jednym kroku się nie zmienia, więc liczymy go raz na zestaw. */
function rozloz(p: Polaczenie, wolne: number): void {
  const { A, L, ile } = p;
  for (let i = 0; i < ile; i++) {
    if (!(wolne & (1 << i))) continue;
    for (let j = 0; j <= i; j++) {
      if (!(wolne & (1 << j))) continue;
      let v = A[i * WIEZOW + j]!;
      for (let k = 0; k < j; k++) if (wolne & (1 << k)) v -= L[i * WIEZOW + k]! * L[j * WIEZOW + k]!;
      L[i * WIEZOW + j] = i === j ? Math.sqrt(Math.max(v, 1e-18)) : v / L[j * WIEZOW + j]!;
    }
  }
  p.rozlozone = wolne;
}

/** Impulsy w wolnych więzach, które dają zadane prędkości, gdy pozostałe zmieniły się o tyle, ile stoi w `zmiana`. */
function rozwiazWolne(p: Polaczenie, wolne: number): void {
  const { A, L, ile } = p;
  if (p.rozlozone !== wolne) rozloz(p, wolne);
  for (let i = 0; i < ile; i++) {
    if (!(wolne & (1 << i))) continue;
    let b = brak[i]!;
    for (let j = 0; j < ile; j++) if (!(wolne & (1 << j))) b -= A[i * WIEZOW + j]! * zmiana[j]!;
    for (let j = 0; j < i; j++) if (wolne & (1 << j)) b -= L[i * WIEZOW + j]! * zmiana[j]!;
    zmiana[i] = b / L[i * WIEZOW + i]!;
  }
  for (let i = ile - 1; i >= 0; i--) {
    if (!(wolne & (1 << i))) continue;
    let b = zmiana[i]!;
    for (let j = i + 1; j < ile; j++) if (wolne & (1 << j)) b -= L[j * WIEZOW + i]! * zmiana[j]!;
    zmiana[i] = b / L[i * WIEZOW + i]!;
  }
}

/**
 * Uzgadnia prędkości obu części, wszystkie więzy połączenia naraz. Ten, który musiałby ciągnąć, a umie tylko pchać, puszcza.
 * Zwraca największą prędkość, której przedtem brakowało, m/s. Gdy jest pomijalna, siły są już uzgodnione.
 */
export function rozwiazPolaczenie(p: Polaczenie, s: Stan, m: Lekkosc): number {
  const { lewa: a, prawa: b, w, l, nr, ile } = p;
  let najwiecej = 0;
  for (let i = 0; i < ile; i++) {
    const o = nr[i]! * POL;
    brak[i] = w[o + 4]! - (w[o]! * (s.vx[b]! - s.vx[a]!) + w[o + 1]! * (s.vy[b]! - s.vy[a]!) + w[o + 3]! * s.om[b]! - w[o + 2]! * s.om[a]!);
    if (nr[i]! < WYSUW || l[nr[i]!]! > 0 || brak[i]! > 0) najwiecej = Math.max(najwiecej, Math.abs(brak[i]!));
  }
  if (najwiecej < UZGODNIONE) return najwiecej;
  let wolne = (1 << ile) - 1;
  for (let puszcza = true; puszcza;) {
    puszcza = false;
    rozwiazWolne(p, wolne);
    for (let i = 0; i < ile; i++) {
      if (!(wolne & (1 << i)) || nr[i]! < WYSUW || l[nr[i]!]! + zmiana[i]! >= 0) continue;
      wolne &= ~(1 << i);
      zmiana[i] = -l[nr[i]!]!;
      puszcza = true;
    }
  }
  for (let i = 0; i < ile; i++) {
    dodajImpuls(p, s, m, nr[i]!, zmiana[i]!);
    l[nr[i]!]! += zmiana[i]!;
  }
  return najwiecej;
}

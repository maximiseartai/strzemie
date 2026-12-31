/**
 * Prawdziwy kształt przekroju z klocków: suma dodanych minus suma odjętych. Potrzebny wszędzie tam, gdzie nie wystarczy dodać wkładów,
 * czyli do szerokości, części odciętej, obrysu i sprawdzenia, czy klocki na siebie nie zachodzą.
 *
 * Przekrój dzielimy poziomymi liniami przez wszystkie wierzchołki i punkty przecięcia brzegów. Między dwiema sąsiednimi liniami żadne
 * brzegi się nie krzyżują, więc każde pasmo składa się z komórek o lewym i prawym boku z jednego odcinka albo łuku. To podział dokładny.
 */
import { kolejnePary, type Niepusta } from '../krotki.ts';
import { calkiKrawedzi, monotoniczne, odwrocona, suma, ZERO, type Calki, type Kontur, type Krawedz, type Luk, type XY } from './kontur.ts';
import { konturyKlocka, type Klocek, type Zlozony } from './klocki.ts';
import { otoczkaWypukla, type PrzekrojSprezysty, type PunktObrysu } from './rdzen.ts';

/** Wymiary mniejsze od tego są zerem, mm. */
const EPS = 1e-6;

/** Węższy styk niż tyle milimetrów to naroże przy narożu, a nie połączenie. */
const NAJWEZSZY_STYK = 0.02;

/** Krawędź, która idzie stale w górę albo w dół, z numerem klocka. */
interface Bok {
  k: Krawedz;
  klocek: number;
  odjety: boolean;
  y0: number;
  y1: number;
  x(y: number): number;
}

export interface Komorka {
  lewy: Bok;
  prawy: Bok;
}

export interface PasmoKlockow {
  y0: number;
  y1: number;
  komorki: Komorka[];
}

/** Odcinek poziomy, od lewej. */
export interface Ciecie {
  od: number;
  do: number;
}

export interface Obszar {
  pasma: readonly PasmoKlockow[];
  /** Pary klocków dodanych, które na siebie zachodzą, i wspólne pole, mm². */
  zachodza: readonly { a: number; b: number; A: number }[];
  /** Klocki odjęte, które wychodzą poza materiał albo na siebie nawzajem, i to pole. */
  wPustym: readonly { klocek: number; A: number }[];
  /** Liczba części, które się ze sobą nie stykają. */
  czesci: number;
}

export interface ObszarZMaterialem extends Obszar {
  pasma: Niepusta<PasmoKlockow>;
}

export function zMaterialem(obszar: Obszar): ObszarZMaterialem | null {
  const [pierwsze, ...reszta] = obszar.pasma;

  return pierwsze ? { ...obszar, pasma: [pierwsze, ...reszta] } : null;
}

/** Zamiana osi: to samo cięcie pionowe liczymy jako poziome w odwróconym przekroju. */
const zamien = ({ x, y }: XY): XY => ({ x: y, y: x });
const zamieniona = ({ a, b, luk: l }: Krawedz): Krawedz =>
  // Odbicie względem przekątnej odwraca obieg, więc odwracamy też kierunek krawędzi.
  ({ a: zamien(b), b: zamien(a), ...(l && { luk: { s: zamien(l.s), r: l.r, od: Math.PI / 2 - (l.od + l.kat), kat: l.kat } }) });

function utworzBok(k: Krawedz, { klocek, odjety }: Pick<Bok, 'klocek' | 'odjety'>): Bok {
  const [y0, y1] = [Math.min(k.a.y, k.b.y), Math.max(k.a.y, k.b.y)];
  if (!k.luk) {
    const { a, b } = k;

    return { k, klocek, odjety, y0, y1, x: a.x === b.x ? () => a.x : (y) => a.x + ((b.x - a.x) * (Math.min(Math.max(y, y0), y1) - a.y)) / (b.y - a.y) };
  }
  const { s, r } = k.luk;
  const strona = Math.sign((k.a.x + k.b.x) / 2 - s.x) || 1;

  return { k, klocek, odjety, y0, y1, x: (y) => s.x + strona * Math.sqrt(Math.max(0, r * r - (y - s.y) ** 2)) };
}

/** Wysokości, na których przecinają się dwa boki, między ich końcami. */
function przeciecia(p: Bok, q: Bok): number[] {
  const [od, dokad] = [Math.max(p.y0, q.y0), Math.min(p.y1, q.y1)];
  if (dokad - od < EPS) return [];
  const [a, b] = [p.k.luk, q.k.luk];
  const wspolne = (y: number) => y > od + EPS && y < dokad - EPS && Math.abs(p.x(y) - q.x(y)) < 1e-5;

  if (a) return (b ? wysokosciDwochLukow(a, b) : wysokosciProstejZLukiem(q.k, a)).filter(wspolne);

  if (b) return wysokosciProstejZLukiem(p.k, b).filter(wspolne);
  const [d0, d1] = [p.x(od) - q.x(od), p.x(dokad) - q.x(dokad)];

  return d0 * d1 < 0 && Math.min(Math.abs(d0), Math.abs(d1)) > EPS / 10 ? [od + ((dokad - od) * d0) / (d0 - d1)] : [];
}

function wysokosciDwochLukow(a: Luk, b: Luk): number[] {
  const [dx, dy] = [b.s.x - a.s.x, b.s.y - a.s.y];
  const d = Math.hypot(dx, dy);

  if (d < EPS || d > a.r + b.r || d < Math.abs(a.r - b.r)) return [];
  const t = (d * d + a.r * a.r - b.r * b.r) / (2 * d);
  const h = Math.sqrt(Math.max(0, a.r * a.r - t * t));

  return [1, -1].map((z) => a.s.y + (t * dy + z * h * dx) / d);
}

function wysokosciProstejZLukiem(prosty: Krawedz, l: Luk): number[] {
  const [dx, dy] = [prosty.b.x - prosty.a.x, prosty.b.y - prosty.a.y];
  const [fx, fy] = [prosty.a.x - l.s.x, prosty.a.y - l.s.y];
  const [A, B, C] = [dx * dx + dy * dy, fx * dx + fy * dy, fx * fx + fy * fy - l.r * l.r];
  const w = B * B - A * C;

  return w <= 0 ? [] : [1, -1].map((z) => prosty.a.y + (dy * (-B + z * Math.sqrt(w))) / A);
}

/** Część krawędzi między dwiema wysokościami, w jej własnym kierunku. */
export function wycinekBoku({ k, y0, y1, x }: Bok, od: number, dokad: number): Krawedz {
  if (od <= y0 + EPS / 100 && dokad >= y1 - EPS / 100) return k;
  const wGore = k.b.y > k.a.y;
  const [p, q] = [{ x: x(od), y: od }, { x: x(dokad), y: dokad }];
  const [a, b] = wGore ? [p, q] : [q, p];
  if (!k.luk) return { a, b };
  const { s, r } = k.luk;
  const [ka, kb] = [Math.atan2(a.y - s.y, a.x - s.x), Math.atan2(b.y - s.y, b.x - s.x)];
  // Monotoniczny łuk ma najwyżej ćwierć obrotu, więc różnica kątów sprowadzona do (-π, π] jest właśnie nim.
  const kat = ((kb - ka + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return { a, b, luk: { s, r, od: ka, kat } };
}

/** Udział boku w całkach, gdy materiał leży po podanej stronie. Prawy bok biegnie w górę, a lewy w dół. */
function calkiBoku(bok: Bok, od: number, dokad: number, prawy: boolean): Calki {
  const c = calkiKrawedzi(wycinekBoku(bok, od, dokad));
  return (bok.k.b.y > bok.k.a.y) === prawy ? c : suma(ZERO, c, -1);
}
export const calkiKomorki = ({ lewy, prawy }: Komorka, od: number, dokad: number): Calki =>
  suma(calkiBoku(prawy, od, dokad, true), calkiBoku(lewy, od, dokad, false));

/** @param pionowe true = to samo z zamienionymi osiami, czyli pasma pionowe */
export function obszarKlockow(klocki: readonly Klocek[], pionowe = false): Obszar {
  const boki = klocki.flatMap((k, nr) => konturyKlocka(k).flatMap((kontur) => kontur.flatMap((q) => monotoniczne(pionowe ? zamieniona(q) : q))
    .filter((q) => Math.abs(q.b.y - q.a.y) > EPS).map((q) => utworzBok(q, { klocek: nr, odjety: k.odjety }))));

  const wysokosci = boki.flatMap((b) => [b.y0, b.y1]);

  for (const [i, p] of boki.entries()) for (const q of boki.slice(i + 1)) if (p.klocek !== q.klocek) wysokosci.push(...przeciecia(p, q));
  wysokosci.sort((a, b) => a - b);
  const linie = wysokosci.filter((v, i) => v - (wysokosci[i - 1] ?? -Infinity) > EPS);

  const pasma: PasmoKlockow[] = [];
  const pary = new Map<string, number>();
  const puste = new Map<number, number>();

  for (const [y0, y1] of kolejnePary(linie)) {
    const ym = (y0 + y1) / 2;
    // Gdy dwa klocki stykają się bokami, najpierw kończy się lewy, a potem zaczyna prawy. Prawy bok figury biegnie w górę.
    const w = boki.filter((b) => b.y0 <= y0 + EPS && b.y1 >= y1 - EPS).map((b) => ({ b, x: b.x(ym), poczatek: b.k.b.y < b.k.a.y }))
      .sort((p, q) => (Math.abs(p.x - q.x) > EPS ? p.x - q.x : Number(p.poczatek) - Number(q.poczatek)));
    const zaNiskie = y1 - y0 < NAJWEZSZY_STYK;
    const pole = (lewy: Bok, prawy: Bok) => calkiKomorki({ lewy, prawy }, y0, y1).A;
    const wewnatrz = new Set<number>();
    const [dodane, odjete] = [new Set<number>(), new Set<number>()];
    const komorki: Komorka[] = [];
    let otwarta: Bok | null = null;
    let poprzedni: { b: Bok; x: number } | null = null;

    for (const { b, x } of w) {
      if (poprzedni && x - poprzedni.x > EPS) {
        const lewy = poprzedni.b;
        const [d, o] = [[...dodane], [...odjete]];

        for (const [p, k1] of d.entries()) for (const k2 of d.slice(p + 1)) {
          const klucz = `${Math.min(k1, k2)}/${Math.max(k1, k2)}`;
          pary.set(klucz, (pary.get(klucz) ?? 0) + pole(lewy, b));
        }
        // Pierwszy odjęty klocek zabiera materiał, następne nie mają już czego.
        for (const k of o.slice(d.length > 0 ? 1 : 0)) puste.set(k, (puste.get(k) ?? 0) + pole(lewy, b));
        if (d.length > 0 && o.length === 0) otwarta ??= lewy;
        else if (otwarta) {
          komorki.push({ lewy: otwarta, prawy: lewy });
          otwarta = null;
        }
      } else if (zaNiskie && otwarta && poprzedni && dodane.size === 0) {
        komorki.push({ lewy: otwarta, prawy: poprzedni.b });
        otwarta = null;
      }

      const zbior = b.odjety ? odjete : dodane;

      if (wewnatrz.delete(b.klocek)) zbior.delete(b.klocek);
      else {
        wewnatrz.add(b.klocek);
        zbior.add(b.klocek);
      }

      poprzedni = { b, x };
    }

    if (otwarta && poprzedni) komorki.push({ lewy: otwarta, prawy: poprzedni.b });

    if (komorki.length > 0) pasma.push({ y0, y1, komorki });
  }
  const istotne = (A: number) => A > 1e-3;
  return {
    pasma, czesci: policzCzesci(pasma),
    zachodza: [...pary].filter(([, A]) => istotne(A)).map(([klucz, A]) => ({ a: Number(klucz.split('/')[0]), b: Number(klucz.split('/')[1]), A })),
    wPustym: [...puste].filter(([, A]) => istotne(A)).map(([klocek, A]) => ({ klocek, A })),
  };
}

const zakres = ({ lewy, prawy }: Komorka, y: number): Ciecie => ({ od: lewy.x(y), do: prawy.x(y) });
const wspolna = (a: Ciecie, b: Ciecie): boolean => Math.min(a.do, b.do) - Math.max(a.od, b.od) > NAJWEZSZY_STYK;

/** Komórka razem z pasmem, w którym leży, i jego numerem. */
interface Miejsce {
  readonly i: number;
  readonly pasmo: PasmoKlockow;
  readonly komorka: Komorka;
}

/** Sąsiednie komórki: w pasmach, które się stykają, i na wspólnym odcinku tej linii. */
function sasiedzi(pasma: readonly PasmoKlockow[], { i, pasmo: p, komorka }: Miejsce, wGore: boolean): Miejsce[] {
  const obok = wGore ? i + 1 : i - 1;
  const q = pasma[obok];
  const y = wGore ? p.y1 : p.y0;
  if (!q || Math.abs((wGore ? q.y0 : q.y1) - y) > 2 * EPS) return [];
  const tu = zakres(komorka, y);

  return q.komorki.filter((k) => wspolna(tu, zakres(k, y))).map((k) => ({ i: obok, pasmo: q, komorka: k }));
}

function policzCzesci(pasma: readonly PasmoKlockow[]): number {
  const odwiedzone = new Set<Komorka>();
  const pola: number[] = [];
  pasma.forEach((pasmo, i) => pasmo.komorki.forEach((komorka) => {
    if (odwiedzone.has(komorka)) return;
    pola.push(obejdz(pasma, { i, pasmo, komorka }, () => true, odwiedzone).reduce((s, m) => s + calkiKomorki(m.komorka, m.pasmo.y0, m.pasmo.y1).A, 0));
  }));
  // Sam czubek trójkąta bywa węższy od najwęższego styku, ale nie jest osobną częścią.
  const calosc = pola.reduce((a, b) => a + b, 0);
  return pola.filter((A) => A > 1e-5 * calosc).length;
}

function obejdz(pasma: readonly PasmoKlockow[], start: Miejsce, wolno: (i: number) => boolean, odwiedzone = new Set<Komorka>()): Miejsce[] {
  const wynik: Miejsce[] = [];
  const stos = [start];
  odwiedzone.add(start.komorka);

  for (let m = stos.pop(); m; m = stos.pop()) {
    wynik.push(m);

    for (const wGore of [true, false]) {
      if (!wolno(wGore ? m.i + 1 : m.i - 1)) continue;

      for (const obok of sasiedzi(pasma, m, wGore)) {
        if (odwiedzone.has(obok.komorka)) continue;
        odwiedzone.add(obok.komorka);
        stos.push(obok);
      }
    }
  }
  return wynik;
}

export interface Odcieta {
  /** Całki części odciętej. */
  calki: Calki;
  /** Odcinki materiału na linii cięcia, które tę część łączą z resztą. */
  ciecie: Ciecie[];
}

/**
 * Część nad poziomą linią `y` albo pod nią, która trzyma się reszty w miejscu `x`. Gdy tę samą część łączy z resztą kilka odcinków, na przykład dwie ścianki
 * skrzynki, liczą się wszystkie. Na skoku szerokości wygrywa węższa strona, bo tam naprężenie jest większe. null = w tym miejscu nie ma materiału.
 */
export function odcietaCzesc({ pasma }: Obszar, x: number, y: number, nad = true): Odcieta | null {
  const kandydaci = pasma.flatMap((p, i) => {
    if (y < p.y0 - 1e-4 || y > p.y1 + 1e-4) return [];

    const komorka = p.komorki.find((k) => {
      const z = zakres(k, Math.min(Math.max(y, p.y0), p.y1));
      return x >= z.od - 1e-3 && x <= z.do + 1e-3;
    });

    return komorka ? [odetnij(pasma, { i, pasmo: p, komorka }, Math.min(Math.max(y, p.y0), p.y1), nad)] : [];
  });
  const szerokosc = (o: Odcieta) => o.ciecie.reduce((s, c) => s + c.do - c.od, 0);
  return kandydaci.reduce<Odcieta | null>((a, b) => (a === null || szerokosc(b) < szerokosc(a) - EPS ? b : a), null);
}

function odetnij(pasma: readonly PasmoKlockow[], start: Miejsce, y: number, nad: boolean): Odcieta {
  let calki = ZERO;
  const ciecie: Ciecie[] = [];

  for (const { i, pasmo: { y0, y1 }, komorka } of obejdz(pasma, start, (k) => (nad ? k >= start.i : k <= start.i))) {
    calki = suma(calki, calkiKomorki(komorka, nad && i === start.i ? y : y0, !nad && i === start.i ? y : y1));

    if (i === start.i) ciecie.push(zakres(komorka, y));
  }
  return { calki, ciecie: ciecie.sort((a, b) => a.od - b.od) };
}

/**
 * Część między linią cięcia `y` a poziomą osią symetrii, która dochodzi do cięcia w miejscu `x`. Od siły działającej wzdłuż tej osi przepływ
 * na niej jest zerem, więc w przekroju zamkniętym to jedyna część, której równowagę widać bez dodatkowych równań.
 */
export function czescDoOsi({ pasma }: Obszar, x: number, y: number, os: number): Odcieta | null {
  const [dol, gora] = [Math.min(y, os), Math.max(y, os)];
  if (gora - dol < 1e-6) return null;

  const wPasie = (i: number) => {
    const p = pasma[i];

    return p !== undefined && p.y1 > dol + EPS && p.y0 < gora - EPS;
  };

  const start = pasma.findIndex((p, i) => wPasie(i) && y >= p.y0 - 1e-4 && y <= p.y1 + 1e-4);
  const pasmo = pasma[start];

  if (!pasmo) return null;
  const wysokosc = Math.min(Math.max(y, pasmo.y0), pasmo.y1);
  const przyCieciu = pasmo.komorki.find((k) => x >= k.lewy.x(wysokosc) - 1e-3 && x <= k.prawy.x(wysokosc) + 1e-3);

  if (!przyCieciu) return null;
  let calki = ZERO;
  const ciecie: Ciecie[] = [];

  for (const { i, pasmo: p, komorka } of obejdz(pasma, { i: start, pasmo, komorka: przyCieciu }, wPasie)) {
    calki = suma(calki, calkiKomorki(komorka, Math.max(p.y0, dol), Math.min(p.y1, gora)));

    if (i === start) ciecie.push(zakres(komorka, wysokosc));
  }
  return { calki, ciecie };
}

/** Czy pionowa prosta `x` jest osią symetrii. */
export function symetrycznyWzgledem({ pasma }: Obszar, x: number): boolean {
  return pasma.every((p) => [p.y0, (p.y0 + p.y1) / 2, p.y1].every((y) => {
    const c = p.komorki.map((k) => zakres(k, y));
    return c.every((q, i) => {
      const lustro = c.at(-1 - i);

      return lustro !== undefined && Math.abs(q.od + lustro.do - 2 * x) < 1e-3 && Math.abs(q.do + lustro.od - 2 * x) < 1e-3;
    });
  }));
}

/** Cały materiał na wysokości `y` i wszystko nad nim. Tak liczy się τ po wysokości w zadaniach. */
export function nadLinia({ pasma }: Obszar, y: number, wyzszaStrona: boolean): Odcieta {
  let calki = ZERO;
  let ciecie: Ciecie[] = [];
  for (const { y0, y1, komorki } of pasma) {
    if (y1 <= y + (wyzszaStrona ? EPS : -EPS)) continue;
    const od = Math.max(y0, y);
    for (const k of komorki) if (y1 - od > EPS) calki = suma(calki, calkiKomorki(k, od, y1));
    if (y0 <= y + EPS && ciecie.length === 0) ciecie = komorki.map((k) => zakres(k, Math.min(y, y1)));
  }
  return { calki, ciecie };
}

/** Krawędzie prawdziwego brzegu, z materiałem po lewej. */
export function brzegObszaru({ pasma }: Obszar): Krawedz[] {
  const brzeg: Krawedz[] = [];
  // Bok, który ciągnie się przez kilka pasm, jest jedną krawędzią.
  interface Otwarty { bok: Bok; prawy: boolean; y0: number; y1: number }
  const otwarte = new Map<string, Otwarty>();
  const nr = new Map<Bok, number>();

  const numerBoku = (bok: Bok): number => {
    const jest = nr.get(bok) ?? nr.size;
    nr.set(bok, jest);

    return jest;
  };

  const zamknij = (o: Otwarty) => {
    const k = wycinekBoku(o.bok, o.y0, o.y1);
    brzeg.push((k.b.y > k.a.y) === o.prawy ? k : odwrocona(k));
  };
  pasma.forEach((p, i) => {
    for (const { lewy, prawy } of p.komorki) for (const [bok, strona] of [[lewy, false], [prawy, true]] as const) {
      const klucz = `${numerBoku(bok)}${strona}`;
      const o = otwarte.get(klucz);
      if (o && o.y1 === p.y0) o.y1 = p.y1;
      else {
        if (o) zamknij(o);
        otwarte.set(klucz, { bok, prawy: strona, y0: p.y0, y1: p.y1 });
      }
    }
    const nastepne = pasma[i + 1];
    const styk = nastepne && nastepne.y0 === p.y1;
    if (i === 0) brzeg.push(...poziome([], zakresy(p.komorki, p.y0), p.y0));
    brzeg.push(...poziome(zakresy(p.komorki, p.y1), styk ? zakresy(nastepne.komorki, p.y1) : [], p.y1));
    if (nastepne && !styk) brzeg.push(...poziome([], zakresy(nastepne.komorki, nastepne.y0), nastepne.y0));
  });
  for (const o of otwarte.values()) zamknij(o);
  return brzeg;
}

type Zakres = readonly [number, number];
const zakresy = (komorki: readonly Komorka[], y: number): Zakres[] => komorki.map((k) => [k.lewy.x(y), k.prawy.x(y)]);

/** Części poziomej linii, które mają materiał tylko po jednej stronie. Górna krawędź biegnie w lewo, a dolna w prawo. */
function poziome(pod: readonly Zakres[], nad: readonly Zakres[], y: number): Krawedz[] {
  const x = [...new Set([...pod, ...nad].flat())].sort((a, b) => a - b);
  const w = (lista: readonly Zakres[], s: number) => lista.some(([od, dokad]) => s > od && s < dokad);

  return kolejnePary(x).flatMap(([a, b]): Krawedz[] => {
    if (b - a < 1e-6) return [];
    const [dol, gora] = [w(pod, (a + b) / 2), w(nad, (a + b) / 2)];
    if (dol === gora) return [];
    return [dol ? { a: { x: b, y }, b: { x: a, y } } : { a: { x: a, y }, b: { x: b, y } }];
  });
}

/** Ten sam brzeg złożony w zamknięte pętle, do rysowania. Tam, gdzie w jednym punkcie spotykają się cztery krawędzie, wybór drogi nie zmienia wypełnienia. */
export function obrysObszaru(obszar: Obszar): Kontur[] {
  const reszta = brzegObszaru(obszar);
  const petle: Kontur[] = [];

  for (let pierwsza = reszta.pop(); pierwsza; pierwsza = reszta.pop()) {
    const petla: Kontur = [];

    for (let k: Krawedz | undefined = pierwsza; k;) {
      petla.push(k);
      const { x, y } = k.b;
      const i = reszta.findIndex((q) => Math.abs(q.a.x - x) + Math.abs(q.a.y - y) < 1e-3);
      k = i < 0 ? undefined : reszta.splice(i, 1)[0];
    }
    petle.push(petla);
  }
  return petle;
}

/** Co tyle stawiamy punkty na łuku. Rdzeń z takich cięciw jest mniejszy od dokładnego o 0,004%. */
export const KROK_LUKU = Math.PI / 180;

/** Punkty brzegu do otoczki: wierzchołki i łuki co 1°. Na otoczce leżą największe naprężenia i z niej powstaje rdzeń. */
export function punktyObrysu({ pasma }: Obszar): PunktObrysu[] {
  // Ta sama pionowa krawędź policzona z dwóch klocków różni się na ostatniej cyfrze. Otoczka sortuje po tej współrzędnej i zgubiłaby naroże.
  const naSiatce = (v: number) => Math.round(v * 1e7) / 1e7 || 0;
  const punkt = (q: XY) => ({ y: naSiatce(q.y), z: naSiatce(-q.x) });
  return pasma.flatMap(({ y0, y1, komorki }) => komorki.flatMap(({ lewy, prawy }) => [lewy, prawy].flatMap((bok): PunktObrysu[] => {
    const { a, b, luk: l } = wycinekBoku(bok, y0, y1);
    if (!l) return [a, b].map(punkt);
    const wSrodku = (q: XY) => Math.abs(q.y - bok.k.a.y) > 1e-4 && Math.abs(q.y - bok.k.b.y) > 1e-4;
    const [min, max] = l.kat > 0 ? [l.od, l.od + l.kat] : [l.od + l.kat, l.od];
    const srodkowe: PunktObrysu[] = [];
    for (let i = Math.ceil(min / KROK_LUKU + 1e-6); i * KROK_LUKU < max - 1e-8; i++) srodkowe.push({ ...punkt({ x: l.s.x + l.r * Math.cos(i * KROK_LUKU), y: l.s.y + l.r * Math.sin(i * KROK_LUKU) }), luk: l.r });
    return [...[a, b].map((q) => ({ ...punkt(q), ...(wSrodku(q) ? { luk: l.r } : {}) })), ...srodkowe];
  })));
}

/** Ten sam przekrój w układzie `rdzen.ts`, gdzie y jest wysokością, a z rośnie w lewo na rysunku. */
export const doSprezystego = (p: Zlozony, obszar: Obszar): PrzekrojSprezysty =>
  ({ A: p.A, yc: p.y, zc: -p.x, I: p.Ix, Ibok: p.Iy, D: -p.Ixy || 0, otoczka: otoczkaWypukla(punktyObrysu(obszar)) });

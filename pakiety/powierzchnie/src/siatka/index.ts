/**
 * Siatka z dokumentu. Jedyne miejsce, które wie, gdzie trzeba ją zagęścić: przy wklęsłych narożach, przy końcach podpór i pod siłami,
 * czyli tam, gdzie naprężenia zmieniają się najszybciej, oraz w wąskich miejscach, na przykład w nadprożu nad otworem.
 */
import { odPunktuDoOdcinka, katyNarozy, podwojnePole, type Powierzchnia, type Punkt } from '../schemat.ts';
import { podziel, type Odcinek } from './trojkaty.ts';

export interface Krawedz {
  /** Narożnik, od którego się zaczyna. Koło ma id otworu. */
  id: string;
  a: Punkt;
  b: Punkt;
  dlugosc: number;
  kolo: { x: number; y: number; r: number } | null;
}

/** Bok trójkąta na krawędzi albo na linii podparcia, w kierunku krawędzi. */
export interface Bok {
  a: number;
  b: number;
  srodek: number;
  /** m od początku krawędzi. */
  od: number;
  do: number;
}

export interface Siatka {
  /** Najpierw wierzchołki trójkątów, potem środki boków, m. */
  x: Float64Array;
  y: Float64Array;
  wierzcholki: number;
  /** Po trzy wierzchołki na trójkąt, przeciwnie do ruchu wskazówek zegara. */
  trojkaty: Int32Array;
  /** Po trzy środki boków: od pierwszego wierzchołka do drugiego, od drugiego do trzeciego, od trzeciego do pierwszego. */
  srodki: Int32Array;
  krawedzie: Krawedz[];
  /** Boki każdej krawędzi po kolei. */
  brzeg: Bok[][];
  /** Boki każdej podpory liniowej, także te, które leżą na krawędzi albo na innej linii. */
  linie: Map<string, Bok[]>;
}

/** O ile bok może się wydłużyć na metr odległości od zagęszczenia. */
const WZROST = 0.35;

/** Ile trójkątów ma zwykła powierzchnia bez zagęszczeń. Trójkąt płyty ma mniej węzłów niż trójkąt tarczy, więc potrzeba ich więcej. */
const TROJKATOW = { tarcza: 900, plyta: 1800 };

/** Ile razy krótszy bok przy wklęsłym narożu. W podpartej płycie osobliwość jest silniejsza i psuje wynik w całej płycie. */
const WKLESLE = { tarcza: 3.5, plyta: 30 };

/** W podpartej płycie moment rośnie bez ograniczeń już w narożu szerszym niż 90°. */
const ROZWARTE = 1.7;

/** Bliżej siebie dwa punkty podziału są jednym, m. */
const RAZEM = 1e-3;

export function krawedzieKsztaltu({ obrys, otwory }: Pick<Powierzchnia, 'obrys' | 'otwory'>): Krawedz[] {
  const boki = (n: readonly (Punkt & { id: string })[]): Krawedz[] => n.map((a, i) => {
    const b = n[(i + 1) % n.length]!;

    return { id: a.id, a, b, dlugosc: Math.hypot(b.x - a.x, b.y - a.y), kolo: null };
  });

  return [...boki(obrys), ...otwory.flatMap((o) => {
    if (o.ksztalt === 'wielokat') return boki(o.naroza);
    const a = { x: o.x + o.r, y: o.y };

    return [{ id: o.id, a, b: a, dlugosc: 2 * Math.PI * o.r, kolo: { x: o.x, y: o.y, r: o.r } }];
  })];
}

export const naKrawedzi = ({ a, b, dlugosc, kolo }: Krawedz, s: number): Punkt => {
  if (kolo) return { x: kolo.x + kolo.r * Math.cos(s / kolo.r), y: kolo.y + kolo.r * Math.sin(s / kolo.r) };
  const t = s / dlugosc;

  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
};

/** Pole powierzchni, m². */
export const poleKsztaltu = ({ obrys, otwory }: Pick<Powierzchnia, 'obrys' | 'otwory'>): number =>
  Math.abs(podwojnePole(obrys)) / 2 - otwory.reduce((s, o) => s + (o.ksztalt === 'kolo' ? Math.PI * o.r ** 2 : Math.abs(podwojnePole(o.naroza)) / 2), 0);

/** Odcinek [od, do] krawędzi, na którym coś leży. Słup i siła mają szerokość w mm. */
export function zakresNaKrawedzi(v: { od?: number | undefined; do?: number | undefined } | { s: number; szerokosc: number }, dlugosc: number): [number, number] {
  if (!('s' in v)) return [v.od ?? 0, v.do ?? dlugosc];
  const pol = v.szerokosc / 2000;
  // Podkładka przy samym rogu mieści się na krawędzi tyle, ile się da, i dalej jest symetryczna.
  const srodek = Math.min(Math.max(v.s, RAZEM), dlugosc - RAZEM);
  const p = Math.max(RAZEM, Math.min(pol, srodek, dlugosc - srodek));

  return [srodek - p, srodek + p];
}

/** @param gestosc ile razy krótsze boki niż zwykle */
export function zbudujSiatke(p: Powierzchnia, gestosc = 1): Siatka {
  const krawedzie = krawedzieKsztaltu(p);
  const nr = new Map(krawedzie.map((k, i) => [k.id, i]));
  const hMax = 1.52 * Math.sqrt(poleKsztaltu(p) / TROJKATOW[p.praca]);
  /** Miejsca, w których bok ma być krótszy: x, y, bok. */
  const zrodla: [number, number, number][] = [];
  const zagesc = ({ x, y }: Punkt, h: number) => { if (h < hMax) zrodla.push([x, y, Math.max(h, hMax / 30)]); };

  // --- Punkty podziału krawędzi ---
  const podzialy = krawedzie.map((k) => [0, k.dlugosc]);

  for (const v of [...p.podpory, ...p.obciazenia]) {
    if (!('krawedz' in v)) continue;
    const i = nr.get(v.krawedz)!;
    const k = krawedzie[i]!;
    const [od, dokad] = zakresNaKrawedzi(v, k.dlugosc);
    podzialy[i]!.push(od, dokad);
    const [podpora, szerokosc] = [!('przypadek' in v), 's' in v ? dokad - od : Infinity];

    for (const s of [od, dokad]) {
      const wRogu = s < RAZEM || s > k.dlugosc - RAZEM;

      // Koniec podpory w środku krawędzi to miejsce, w którym naprężenie rośnie bez ograniczeń.
      if (podpora && !wRogu) zagesc(naKrawedzi(k, s), Math.min(hMax / 3, szerokosc / 2));
      else if (szerokosc < Infinity) zagesc(naKrawedzi(k, s), Math.min(hMax / 2, szerokosc / 2));
    }
  }

  // --- Kształt ---
  for (const k of krawedzie) if (k.kolo) for (let j = 0; j < 8; j++) zagesc(naKrawedzi(k, (k.dlugosc * j) / 8), k.dlugosc / 32);

  for (const { x, y, kat } of katyNarozy(p)) {
    const ile = kat > Math.PI * 1.02 ? WKLESLE[p.praca] : p.praca === 'plyta' && kat > ROZWARTE ? 6 : 1;

    if (ile > 1) zagesc({ x, y }, hMax / ile);
  }

  krawedzie.forEach((k, i) => {
    const ile = Math.max(4, Math.min(40, Math.ceil(k.dlugosc / hMax)));

    for (let j = 0; j <= ile; j++) {
      const s = naKrawedzi(k, (k.dlugosc * j) / ile);
      krawedzie.forEach((q, m) => {
        if (m === i || q.a === k.b || q.b === k.a) return;
        const d = q.kolo ? Math.hypot(s.x - q.kolo.x, s.y - q.kolo.y) - q.kolo.r : odPunktuDoOdcinka(s, q.a, q.b);
        zagesc(s, Math.max(d / 2.5, hMax / 12));
      });
    }
  });
  const punkty: Punkt[] = [];
  const odcinki: Odcinek[] = [];
  const stale: Punkt[] = [];

  if (p.praca === 'plyta') {
    for (const v of p.podpory) if (v.rodzaj === 'slup') { zagesc(v, Math.min(hMax / 3, Math.max(v.a, v.b) / 3500)); stale.push(v); }

    for (const v of p.obciazenia) if (v.rodzaj === 'sila') { zagesc(v, v.slad ? Math.min(hMax / 2, Math.max(v.slad.a, v.slad.b) / 3500) : hMax / 4); stale.push(v); }
  }

  const bok = (x: number, y: number): number => {
    let h = hMax;

    for (let i = 0; i < zrodla.length; i++) {
      const z = zrodla[i]!;
      const [dx, dy] = [x - z[0], y - z[1]];
      const v = z[2] + WZROST * Math.sqrt(dx * dx + dy * dy);

      if (v < h) h = v;
    }

    return h / gestosc;
  };

  // --- Linie podparcia przecinają krawędzie i siebie nawzajem dokładnie w węzłach ---
  const linie = (p.praca === 'plyta' ? p.podpory : []).flatMap((v) => (v.rodzaj === 'linia' ? [{ id: v.id, a: v.a, b: v.b, dlugosc: Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y), podzial: [] as number[] }] : []));
  linie.forEach((l, i) => {
    l.podzial.push(0, l.dlugosc);

    if (l.dlugosc < RAZEM) return;
    const u = { x: (l.b.x - l.a.x) / l.dlugosc, y: (l.b.y - l.a.y) / l.dlugosc };

    const zKrawedzia = (k: { a: Punkt; b: Punkt; dlugosc: number }, dopisz: (s: number) => void) => {
      const [ex, ey] = [(k.b.x - k.a.x) / k.dlugosc, (k.b.y - k.a.y) / k.dlugosc];
      const m = u.x * ey - u.y * ex;
      const [rx, ry] = [k.a.x - l.a.x, k.a.y - l.a.y];
      const biegnaRazem = Math.abs(m) * Math.min(l.dlugosc, k.dlugosc) < RAZEM && Math.abs(rx * u.y - ry * u.x) < RAZEM;

      if (biegnaRazem) {
        for (const q of [k.a, k.b]) {
          const t = (q.x - l.a.x) * u.x + (q.y - l.a.y) * u.y;

          if (t > 0 && t < l.dlugosc) l.podzial.push(t);
        }

        for (const q of [l.a, l.b]) {
          const s = (q.x - k.a.x) * ex + (q.y - k.a.y) * ey;

          if (s > 0 && s < k.dlugosc) dopisz(s);
        }

        return;
      }

      if (Math.abs(m) < 1e-9) return;
      const [t, s] = [(rx * ey - ry * ex) / m, (rx * u.y - ry * u.x) / m];

      if (t < -RAZEM || t > l.dlugosc + RAZEM || s < -RAZEM || s > k.dlugosc + RAZEM) return;
      l.podzial.push(Math.max(0, Math.min(l.dlugosc, t)));
      dopisz(Math.max(0, Math.min(k.dlugosc, s)));
    };

    krawedzie.forEach((k, j) => { if (!k.kolo) zKrawedzia(k, (s) => podzialy[j]!.push(s)); });

    for (const q of linie.slice(0, i)) zKrawedzia(q, (s) => q.podzial.push(s));
  });

  // --- Punkty na krawędziach i liniach ---
  const indeks = new Map<string, number>();

  const punkt = (q: Punkt): number => {
    const klucz = `${Math.round(q.x / RAZEM / 0.5)},${Math.round(q.y / RAZEM / 0.5)}`;
    let i = indeks.get(klucz);

    if (i === undefined) { i = punkty.length; indeks.set(klucz, i); punkty.push(q); }

    return i;
  };

  const rozstaw = (gdzie: (s: number) => Punkt, podzial: number[], znak: number, brzeg: boolean, wBetonie: (q: Punkt) => boolean) => {
    const s = podzial.toSorted((a, b) => a - b).filter((v, i, t) => i === 0 || v - t[i - 1]! > RAZEM);
    s[s.length - 1] = Math.max(...podzial);

    for (let i = 1; i < s.length; i++) {
      const [od, dokad] = [s[i - 1]!, s[i]!];

      if (!wBetonie(gdzie((od + dokad) / 2))) continue;

      const miejsca = rowneWzgledem(od, dokad, (v) => {
        const q = gdzie(v);

        return bok(q.x, q.y);
      });

      for (let j = 1; j < miejsca.length; j++) odcinki.push({ a: punkt(gdzie(miejsca[j - 1]!)), b: punkt(gdzie(miejsca[j]!)), znak, brzeg });
    }
  };

  krawedzie.forEach((k, i) => {
    const podzial = k.kolo ? Array.from({ length: 9 }, (_, j) => (k.dlugosc * j) / 8) : podzialy[i]!;
    rozstaw((s) => naKrawedzi(k, k.kolo && s >= k.dlugosc ? 0 : s), podzial, i + 1, true, () => true);
  });
  const proste = krawedzie.filter((k) => !k.kolo);
  linie.forEach((l, i) => {
    const jestJuzWSiatce = (q: Punkt) => [...proste, ...linie.slice(0, i)].some((k) => odPunktuDoOdcinka(q, k.a, k.b) < RAZEM);
    rozstaw((s) => ({ x: l.a.x + (s / l.dlugosc) * (l.b.x - l.a.x), y: l.a.y + (s / l.dlugosc) * (l.b.y - l.a.y) }), l.podzial, krawedzie.length + 1 + i, false, (q) => !jestJuzWSiatce(q) && wBetonie(p, q));
  });
  const zKonca = odcinki.map((o) => [punkty[o.a]!, punkty[o.b]!] as const);

  for (const q of stale) if (wBetonie(p, q) && zKonca.every(([a, b]) => odPunktuDoOdcinka(q, a, b) > 0.35 * bok(q.x, q.y))) punkt({ x: q.x, y: q.y });

  const podzielone = podziel(punkty, odcinki, bok);

  return zeSrodkami(podzielone, krawedzie, linie);
}

export const wBetonie = ({ obrys, otwory }: Pick<Powierzchnia, 'obrys' | 'otwory'>, q: Punkt): boolean =>
  wSrodku(obrys, q) && otwory.every((o) => (o.ksztalt === 'kolo' ? Math.hypot(q.x - o.x, q.y - o.y) > o.r : !wSrodku(o.naroza, q)));

function wSrodku(n: readonly Punkt[], { x, y }: Punkt): boolean {
  let w = false;

  for (let i = 0, j = n.length - 1; i < n.length; j = i++) {
    const [a, b] = [n[i]!, n[j]!];

    if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) w = !w;
  }

  return w;
}

/** 1, gdy idąc krawędzią beton ma się po lewej ręce, -1, gdy po prawej. */
export function strona({ obrys, otwory }: Pick<Powierzchnia, 'obrys' | 'otwory'>, idKrawedzi: string): 1 | -1 {
  if (obrys.some((n) => n.id === idKrawedzi)) return podwojnePole(obrys) > 0 ? 1 : -1;
  const o = otwory.find((v) => (v.ksztalt === 'kolo' ? v.id === idKrawedzi : v.naroza.some((n) => n.id === idKrawedzi)))!;

  return o.ksztalt === 'wielokat' && podwojnePole(o.naroza) < 0 ? 1 : -1;
}

/** Dzieli odcinek tak, żeby każdy kawałek był taką samą częścią pożądanego boku w swoim miejscu. */
function rowneWzgledem(od: number, dokad: number, bok: (s: number) => number): number[] {
  const PROBEK = 48;
  const krok = (dokad - od) / PROBEK;
  const suma = [0];

  for (let i = 0; i < PROBEK; i++) suma.push(suma[i]! + krok / bok(od + (i + 0.5) * krok));
  const ile = Math.max(1, Math.ceil(suma[PROBEK]! - 0.15));
  const wynik = [od];
  let i = 0;

  for (let j = 1; j < ile; j++) {
    const cel = (suma[PROBEK]! * j) / ile;

    while (suma[i + 1]! < cel) i++;
    wynik.push(od + krok * (i + (cel - suma[i]!) / (suma[i + 1]! - suma[i]!)));
  }

  wynik.push(dokad);

  return wynik;
}

interface Linia { id: string; a: Punkt; b: Punkt; dlugosc: number }

function bokiNaLinii(boki: readonly Bok[], { a, b, dlugosc }: Linia, x: ArrayLike<number>, y: ArrayLike<number>): Bok[] {
  if (dlugosc < RAZEM) return [];
  const wzdluz = (v: number) => ((x[v]! - a.x) * (b.x - a.x) + (y[v]! - a.y) * (b.y - a.y)) / dlugosc;
  const naLinii = (v: number) => odPunktuDoOdcinka({ x: x[v]!, y: y[v]! }, a, b) < RAZEM;

  return boki.flatMap((q) => {
    if (!naLinii(q.a) || !naLinii(q.b)) {
      return [];
    }

    const [od, dokad] = [wzdluz(q.a), wzdluz(q.b)];

    return [od < dokad ? { ...q, od, do: dokad } : { ...q, a: q.b, b: q.a, od: dokad, do: od }];
  }).toSorted((p, q) => p.od - q.od);
}

function zeSrodkami({ x, y, trojkaty, znaki }: ReturnType<typeof podziel>, krawedzie: Krawedz[], linie: readonly Linia[]): Siatka {
  const n = x.length;
  const srodki = new Int32Array(trojkaty.length).fill(-1);

  // Punkt z podziału odcinka leży na cięciwie i na siatce liczb całkowitych. Wraca dokładnie na krawędź.
  for (let i = 0; i < znaki.length; i++) {
    const k = krawedzie[znaki[i]! - 1];

    if (!k) continue;

    for (const v of [trojkaty[i]!, trojkaty[i - (i % 3) + ((i + 1) % 3)]!]) {
      if (k.kolo) {
        const r = k.kolo.r / Math.hypot(x[v]! - k.kolo.x, y[v]! - k.kolo.y);
        [x[v], y[v]] = [k.kolo.x + r * (x[v]! - k.kolo.x), k.kolo.y + r * (y[v]! - k.kolo.y)];
      } else {
        const [ux, uy] = [(k.b.x - k.a.x) / k.dlugosc, (k.b.y - k.a.y) / k.dlugosc];
        const obok = (x[v]! - k.a.x) * uy - (y[v]! - k.a.y) * ux;
        x[v]! -= obok * uy;
        y[v]! += obok * ux;
      }
    }
  }

  const [X, Y] = [[...x], [...y]];
  const brzeg: Bok[][] = krawedzie.map(() => []);
  const wewnetrzne: Bok[][] = linie.map(() => []);
  /** Bok (mniejszy, większy numer) → numer środka. */
  const numer = new Map<number, number>();

  for (let t = 0; t < trojkaty.length; t += 3) for (let i = 0; i < 3; i++) {
    const [a, b] = [trojkaty[t + i]!, trojkaty[t + ((i + 1) % 3)]!];
    const klucz = Math.min(a, b) * n + Math.max(a, b);
    let m = numer.get(klucz);

    if (m === undefined) {
      m = X.length;
      numer.set(klucz, m);
      const srodek = { x: (x[a]! + x[b]!) / 2, y: (y[a]! + y[b]!) / 2 };
      const znak = znaki[t + i]!;
      const k = krawedzie[znak - 1];

      if (k?.kolo) {
        // Środek boku na kole leży na łuku, a nie na cięciwie.
        const [dx, dy] = [srodek.x - k.kolo.x, srodek.y - k.kolo.y];
        const r = k.kolo.r / Math.hypot(dx, dy);
        [srodek.x, srodek.y] = [k.kolo.x + r * dx, k.kolo.y + r * dy];
      }

      X.push(srodek.x);
      Y.push(srodek.y);

      if (znak > 0) {
        const poczatek = k ? k.a : linie[znak - 1 - krawedzie.length]!.a;
        const kolo = k?.kolo;
        const s = (v: number) => (kolo ? kolo.r * ((Math.atan2(y[v]! - kolo.y, x[v]! - kolo.x) + 2 * Math.PI) % (2 * Math.PI)) : Math.hypot(x[v]! - poczatek.x, y[v]! - poczatek.y));
        const [sa, sb] = [s(a), s(b)];
        const naprzod = kolo ? (sb - sa + k.dlugosc) % k.dlugosc < k.dlugosc / 2 : sa < sb;
        const [p, q, od, dokad] = naprzod ? [a, b, sa, sb] : [b, a, sb, sa];
        (k ? brzeg[znak - 1]! : wewnetrzne[znak - 1 - krawedzie.length]!).push({ a: p, b: q, srodek: m, od, do: kolo && dokad < od ? k.dlugosc : dokad });
      }
    }

    srodki[t + i] = m;
  }

  for (const b of brzeg) b.sort((p, q) => p.od - q.od);
  const wszystkie = [...brzeg, ...wewnetrzne].flat();

  return { x: Float64Array.from(X), y: Float64Array.from(Y), wierzcholki: n, trojkaty, srodki, krawedzie, brzeg, linie: new Map(linie.map((l) => [l.id, bokiNaLinii(wszystkie, l, x, y)])) };
}

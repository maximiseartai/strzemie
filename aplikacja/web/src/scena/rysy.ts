/**
 * Rysy na betonie: gdzie stoją i jaki mają kształt. Miejsca podaje próba do zniszczenia i wyznaczamy je raz dla belki. Od obciążenia
 * zależy tylko, które widać, jak wysoko sięgają i jak są szerokie, a to liczy shader z tablicy pól. Reguły W1 do W25: research/08, rozdział 7.
 */
import type { Geometria, Model, RysaProby } from '@strzemie/silnik';

export interface Rysa {
  /** Przy krawędzi rozciąganej, a ukośna i spiralna w połowie wysokości przedniej ściany, m. */
  x: number;
  strona: 'dol' | 'gora';
  rodzaj: RysaProby['rodzaj'];
}

const zginanie = (r: Pick<Rysa, 'rodzaj'>) => r.rodzaj === 'glowna' || r.rodzaj === 'krotka';

/** Dokłada rysy co ten sam odstęp aż do końców belki, bo po przesunięciu siły beton pęknie także tam. */
function uzupelnij(znane: readonly Rysa[], L: number): Rysa[] {
  if (znane.length < 2) return [...znane];
  const odstepy = znane.slice(1).map((r, i) => r.x - znane[i]!.x).sort((a, b) => a - b);
  const s = odstepy[odstepy.length >> 1]!;
  if (!(s > 0.01)) return [...znane];
  const inna = (r: Rysa, x: number): Rysa => ({ ...r, x, rodzaj: r.rodzaj === 'glowna' ? 'krotka' : r.rodzaj === 'krotka' ? 'glowna' : r.rodzaj });
  const wynik: Rysa[] = [znane[0]!];
  while (wynik[0]!.x - s > 0.3 * s) wynik.unshift(inna(wynik[0]!, wynik[0]!.x - s));
  for (const r of znane.slice(1)) {
    for (let w = wynik.at(-1)!; r.x - w.x > 1.5 * s; w = wynik.at(-1)!) wynik.push(inna(w, w.x + (r.x - w.x) / Math.round((r.x - w.x) / s)));
    // Na styku dwóch serii mogłyby stanąć obok siebie dwie długie.
    if (r.rodzaj === 'glowna' && wynik.at(-1)!.rodzaj === 'glowna') wynik[wynik.length - 1] = { ...wynik.at(-1)!, rodzaj: 'krotka' };
    wynik.push(r);
  }
  while (wynik.at(-1)!.x + s < L - 0.3 * s) wynik.push(inna(wynik.at(-1)!, wynik.at(-1)!.x + s));
  return wynik;
}

const obwodBetonu = ({ geometria: { obrys } }: Model): number =>
  obrys.reduce((s, a, i) => s + Math.hypot(obrys[(i + 1) % obrys.length]!.y - a.y, obrys[(i + 1) % obrys.length]!.z - a.z), 0) / 1000;

/**
 * Spirale przed zniszczeniem biegną pod 45°, więc pełny obieg zajmuje wzdłuż belki tyle, ile ma obwód. Odstęp poprawiamy tak, żeby koniec
 * jednej trafiał na tylnej ścianie w początek innej. Zaczynają się też za końcami belki, bo stamtąd wchodzą na nią kolejne zwoje.
 */
function spirale(znane: readonly Rysa[], model: Model): Rysa[] {
  const srodkowa = znane[znane.length >> 1];
  if (!srodkowa) return [];
  const obwod = obwodBetonu(model);
  const rozstaw = znane.length > 1 ? (znane.at(-1)!.x - znane[0]!.x) / (znane.length - 1) : obwod / 3;
  const s = obwod / Math.max(1, Math.round(obwod / Math.max(rozstaw, 0.05)));
  const [od, do_] = [-obwod / 2, model.projekt.belka.dlugosc + obwod / 2];
  const pierwsza = Math.ceil((od - srodkowa.x) / s);
  return Array.from({ length: Math.floor((do_ - srodkowa.x) / s) - pierwsza + 1 }, (_, k) => ({ ...srodkowa, x: srodkowa.x + (pierwsza + k) * s }));
}

/** Belka bez obciążeń. Dopóki się nie zmieni, rysy stoją w tych samych miejscach. */
const belka = ({ projekt: { belka: b, przekroj, zbrojenie, materialy } }: Model): string => JSON.stringify([b, przekroj, zbrojenie, materialy]);

const PAMIETANE = 40;
const ustalone = new Map<string, Rysa[]>();
let ostatnie: readonly Rysa[] = [];

const maStrzemiona = ({ sekcje }: Model, x: number) => (sekcje.find((s) => x <= s.doX) ?? sekcje.at(-1)!).strzemiona !== null;

/**
 * Rysy tej belki. Pierwsza próba ustala ich miejsca na stałe. Późniejsza dokłada tylko rodzaj, którego jeszcze nie było, na przykład
 * rysy od góry, gdy siła stanęła na wsporniku. `null` = próba dopiero się liczy, więc zostają miejsca z poprzedniej belki.
 */
export function rysyBelki(model: Model, proba: readonly RysaProby[] | null): readonly Rysa[] {
  const L = model.projekt.belka.dlugosc;
  const klucz = belka(model);
  const znane = ustalone.get(klucz);
  if (!proba) return znane ?? (ostatnie.every((r) => r.x <= L) ? ostatnie : ostatnie.filter((r) => r.x <= L));
  // Bez strzemion pierwsza rysa ukośna jest ostatnią i stoi tam, gdzie każe jej siła, więc zawsze bierzemy ją z bieżącej próby.
  const pojedyncza = (r: Rysa) => r.rodzaj === 'ukosna' && !maStrzemiona(model, r.x);
  const stale = (znane ?? []).filter((r) => !pojedyncza(r));
  const grupa = (z: (r: Rysa) => boolean, rozstaw = (nowe: readonly Rysa[]) => uzupelnij(nowe, L)) => {
    const juz = stale.filter(z);
    return juz.length > 0 ? juz : rozstaw(proba.filter((r) => z(r) && !pojedyncza(r)));
  };
  // Obok siebie mogą się układać rysy od siły poprzecznej i od skręcania. Dołożone zostają po stronie, po której próba pokazała ich rodzaj.
  const skosne = proba.filter((r) => !zginanie(r));
  const swoje = (r: Rysa) => skosne.length === 0
    || skosne.reduce((a, b) => (Math.abs(b.x - r.x) < Math.abs(a.x - r.x) ? b : a)).rodzaj === r.rodzaj;
  const dol = grupa((r) => zginanie(r) && r.strona === 'dol');
  const gora = grupa((r) => zginanie(r) && r.strona === 'gora');
  const wynik: Rysa[] = [
    ...dol, ...gora, ...grupa((r) => r.rodzaj === 'ukosna', (nowe) => uzupelnij(nowe, L).filter(swoje)),
    ...grupa((r) => r.rodzaj === 'spiralna', (nowe) => spirale(nowe, model).filter(swoje)), ...proba.filter(pojedyncza),
  ].map(({ x, strona, rodzaj }) => ({ x, strona, rodzaj }));
  ustalone.delete(klucz);
  ustalone.set(klucz, wynik);
  if (ustalone.size > PAMIETANE) ustalone.delete(ustalone.keys().next().value!);
  ostatnie = wynik;
  return wynik;
}

// ---------------------------------------------------------------- kształt

const hasz = (x: number, y: number, z: number): number => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const gladko = (t: number) => t * t * (3 - 2 * t);

/** Powtarzalny szum od 0 do 1, ciągły w `x` i `y`. `z` wybiera wzór. */
export function szum(x: number, y: number, z: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [gladko(x - ix), gladko(y - iy)];
  const w = (a: number, b: number) => hasz(ix + a, iy + b, z);
  return (w(0, 0) * (1 - u) + w(1, 0) * u) * (1 - v) + (w(0, 1) * (1 - u) + w(1, 1) * u) * v;
}
export const losowa = hasz;

/** Rysa ukośna: 41° w środku wysokości, łagodniej przy prętach i pod siłą. W12. */
const COT_W_SRODKU = 1.15;
/** Bez strzemion jedna rysa biegnie od siły aż do prętów daleko od niej. Strzemiona zatrzymują ją wcześniej, więc każda z wielu jest prostsza. */
const WYGIECIE_S = { bezStrzemion: 0.4, zeStrzemionami: 0.12 } as const;
/** W półce teownika rysa się spłaszcza do 18°. W25. */
const COT_W_POLCE = 3.08;
/** Jaką część wysokości zostawia ukośna rysa przy krawędzi ściskanej. */
const NAD_RYSA = 0.1;

/** Odchylenie ukośnej rysy od jej środka na wysokości `y`, gdy wznosi się w prawo. Wszystko w metrach. */
export function ksztaltUkosnej(g: Geometria, strona: Rysa['strona'], yPretow: number, strzemiona: boolean): (y: number) => number {
  const h = g.h / 1000;
  const wygiecie = strzemiona ? WYGIECIE_S.zeStrzemionami : WYGIECIE_S.bezStrzemion;
  const doGory = (y: number) => (strona === 'dol' ? y : h - y);
  const [od, do_] = [doGory(yPretow), (1 - NAD_RYSA) * h];
  const polka = g.polki.find((p) => p.strona !== strona);
  const podPolka = polka ? doGory((polka.strona === 'gora' ? polka.y0 : polka.y1) / 1000) : Infinity;
  const wysokosc = do_ - od;
  const s = (v: number) => {
    const w = (2 * (v - od)) / wysokosc - 1;
    // Nachylenie w środku to (1 - wygięcie) całej długości rzutu na wysokość rysy.
    return ((COT_W_SRODKU * wysokosc) / (2 * (1 - wygiecie))) * ((1 - wygiecie) * w + wygiecie * w ** 3);
  };
  const srodek = s(h / 2);
  return (y) => {
    const v = Math.min(Math.max(doGory(y), od), do_);
    const x = v <= podPolka ? s(v) : s(podPolka) + COT_W_POLCE * (v - podPolka);
    return (strona === 'dol' ? 1 : -1) * (x - srodek);
  };
}

/** Wysokość dolnej lub górnej warstwy prętów w miejscu `x`, m. Bez prętów rysa zaczyna się przy krawędzi. */
function poziomPretow({ sekcje, geometria: { h } }: Model, x: number, strona: Rysa['strona']): number {
  const { prety } = sekcje.find((s) => x <= s.doX) ?? sekcje.at(-1)!;
  const poStronie = prety.map((p) => p.y).filter((y) => (strona === 'dol' ? y < h / 2 : y > h / 2));
  const y = strona === 'dol' ? Math.min(...poStronie, 0.12 * h) : Math.max(...poStronie, 0.88 * h);
  return y / 1000;
}

/** Punkty jednej rysy na jednej ścianie. `dx` liczy się od `x` rysy. */
interface Lamana {
  normalna: readonly [number, number];
  punkty: { dx: number; y: number; z: number }[];
}

/**
 * Rysa przecina belkę na wylot, więc obiega cały obrys i na krawędziach się nie przerywa. Wysokość, do której sięga, ucina dopiero shader.
 * Rysa od zginania i ukośna to przecięcie obrysu powierzchnią, a spirala biegnie po obwodzie pod stałym kątem.
 */
export function lamaneRysy(model: Model, r: Rysa, nr: number): Lamana[] {
  const { geometria } = model;
  const h = geometria.h / 1000;
  const obrys = geometria.obrys.map(({ y, z }) => ({ y: y / 1000, z: z / 1000 }));
  const boki = obrys.map((a, i) => ({ a, b: obrys[(i + 1) % obrys.length]! }));
  const dlugosci = boki.map(({ a, b }) => Math.hypot(b.y - a.y, b.z - a.z));
  const obwod = obwodBetonu(model);
  // Obrys zaczyna się w prawym dolnym narożu i idzie najpierw w górę po przedniej ścianie.
  let doPolowy = 0;
  for (const [i, { a, b }] of boki.entries()) {
    if (a.y <= h / 2 && b.y > h / 2) {
      doPolowy += (dlugosci[i]! * (h / 2 - a.y)) / (b.y - a.y);
      break;
    }
    doPolowy += dlugosci[i]!;
  }
  const yPretow = poziomPretow(model, r.x, r.strona);
  const ukosna = ksztaltUkosnej(geometria, r.strona, yPretow, maStrzemiona(model, r.x));
  const [yOd, yDo] = r.rodzaj === 'spiralna' ? [-1, h + 1]
    : r.rodzaj === 'ukosna' ? (r.strona === 'dol' ? [yPretow, (1 - NAD_RYSA) * h] : [NAD_RYSA * h, yPretow])
      : r.strona === 'dol' ? [-1, 0.97 * h] : [0.03 * h, h + 1];
  const drzenie = (y: number, z: number, ile: number) => 2 * ile * h * (szum((y + 9) / (0.13 * h), (z + 9) / (0.2 * h), nr) - 0.5);

  let droga = 0;
  return boki.flatMap(({ a, b }, i): Lamana[] => {
    const dl = dlugosci[i]!;
    const start = droga;
    droga += dl;
    if (dl === 0) return [];
    // Przycięcie boku do wysokości, na której rysa w ogóle może być.
    const u = (y: number) => (y - a.y) / (b.y - a.y);
    let [u0, u1] = [0, 1];
    if (Math.abs(b.y - a.y) < 1e-9) {
      if (a.y < yOd || a.y > yDo) return [];
    } else {
      [u0, u1] = [Math.max(0, Math.min(u(yOd), u(yDo))), Math.min(1, Math.max(u(yOd), u(yDo)))];
      if (u1 - u0 < 1e-6) return [];
    }
    const odcinek = (t0: number, t1: number, przesuniecie: number): Lamana => {
      const ile = Math.max(1, Math.ceil((dl * (t1 - t0)) / (0.05 * h)));
      return {
        normalna: [-(b.z - a.z) / dl, (b.y - a.y) / dl],
        punkty: Array.from({ length: ile + 1 }, (_, k) => {
          const t = t0 + ((t1 - t0) * k) / ile;
          const [y, z] = [a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t];
          if (r.rodzaj === 'ukosna') return { dx: ukosna(y) + drzenie(y, z, 0.012), y, z };
          return { dx: r.rodzaj === 'spiralna' ? start + dl * t - doPolowy + przesuniecie : drzenie(y, z, 0.03), y, z };
        }),
      };
    };
    if (r.rodzaj !== 'spiralna') return [odcinek(u0, u1, 0)];
    // Pełny obieg od tylnej ściany do tylnej, ze środkiem na przedniej. Bok, na którym się zamyka, składa się z dwóch końców.
    const zamkniecie = (doPolowy + obwod / 2 - start) / dl;
    return zamkniecie <= 0 ? [odcinek(0, 1, -obwod)] : zamkniecie >= 1 ? [odcinek(0, 1, 0)] : [odcinek(0, zamkniecie, 0), odcinek(zamkniecie, 1, -obwod)];
  });
}

export const RODZAJE = ['glowna', 'krotka', 'ukosna', 'spiralna'] as const satisfies readonly Rysa['rodzaj'][];

/** Bufory wstęg: dwa wierzchołki na punkt, rozsuwane dopiero na ekranie, więc rysa ma stałą grubość z każdej odległości. */
export interface WstegiRys {
  position: Float32Array;
  normal: Float32Array;
  /** Kierunek rysy. */
  aKier: Float32Array;
  /** x rysy, rodzaj, strona razem z długością krótkiej rysy w m (ujemna = od góry), bok wstęgi. */
  aRysa: Float32Array;
  indeksy: Uint32Array;
}

/** `kierunek` podaje pochylenie na stałe, gdy belka już pękła. W żywej belce odwraca je shader, bo zmienia się z siłą. */
export function wstegiRys(model: Model, rysy: readonly Rysa[], kierunek: (r: Rysa) => 1 | -1 = () => 1): WstegiRys {
  const h = model.geometria.h / 1000;
  const [poz, norm, kier, cechy, ind]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
  rysy.forEach((r, nr) => {
    const znak = zginanie(r) ? 1 : kierunek(r);
    const dlugosc = r.rodzaj === 'krotka' ? (0.12 + 0.16 * hasz(nr, 3, 11)) * h : 1;
    for (const { normalna: [ny, nz], punkty } of lamaneRysy(model, r, nr)) {
      punkty.forEach((q, k) => {
        const [a, b] = [punkty[Math.max(k - 1, 0)]!, punkty[Math.min(k + 1, punkty.length - 1)]!];
        const k3 = [znak * (b.dx - a.dx), b.y - a.y, b.z - a.z];
        const dl = Math.hypot(...k3);
        for (const bok of [-1, 1]) {
          poz.push(znak * q.dx, q.y, q.z);
          norm.push(0, ny, nz);
          kier.push(k3[0]! / dl, k3[1]! / dl, k3[2]! / dl);
          cechy.push(r.x, RODZAJE.indexOf(r.rodzaj), (r.strona === 'dol' ? 1 : -1) * dlugosc, bok);
        }
        const w = cechy.length / 4;
        if (k > 0) ind.push(w - 4, w - 3, w - 1, w - 4, w - 1, w - 2);
      });
    }
  });
  return {
    position: new Float32Array(poz), normal: new Float32Array(norm), aKier: new Float32Array(kier), aRysa: new Float32Array(cechy), indeksy: new Uint32Array(ind),
  };
}

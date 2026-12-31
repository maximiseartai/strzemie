/**
 * Rysy na betonie: gdzie stoją i jaki mają kształt. Miejsca podaje próba do zniszczenia i wyznaczamy je raz dla belki. Od obciążenia
 * zależy tylko, które widać, jak wysoko sięgają i jak są szerokie, a to liczy shader z tablicy pól. Reguły W1 do W25: research/08, rozdział 7.
 */
import type { Geometria, Model, PolaStanu, Proba, RysaProby, Tablica } from '@strzemie/silnik';
import { wMiejscu, type WStacjach } from './pola.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

export interface Rysa {
  /** Przy krawędzi rozciąganej, a ukośna i spiralna w połowie wysokości przedniej ściany, m. */
  x: number;
  strona: 'dol' | 'gora';
  rodzaj: RysaProby['rodzaj'];
  /** Droga spirali wzdłuż belki na jednym obiegu, od tylnej ściany do tylnej, w równych krokach po obwodzie, m. Bez niej spirala ma wszędzie 45°. */
  zwoj?: readonly number[];
}

/** Siły w chwili zniszczenia. Od nich zależy pochylenie spirali. */
export interface SilyWBelce extends WStacjach {
  readonly sily: Pick<PolaStanu['sily'], 'M' | 'T'>;
}

const zginanie = (r: Pick<Rysa, 'rodzaj'>) => r.rodzaj === 'glowna' || r.rodzaj === 'krotka';

/** Dokłada rysy co ten sam odstęp aż do końców belki, bo po przesunięciu siły beton pęknie także tam. */
function uzupelnij(znane: readonly Rysa[], L: number): Rysa[] {
  if (znane.length < 2) return [...znane];
  const odstepy = znane.slice(1).map((r, i) => r.x - wymagane(znane[i], 'rysa').x).sort((a, b) => a - b);
  const s = element(odstepy, odstepy.length >> 1);
  if (!(s > 0.01)) return [...znane];
  const inna = (r: Rysa, x: number): Rysa => ({ ...r, x, rodzaj: r.rodzaj === 'glowna' ? 'krotka' : r.rodzaj === 'krotka' ? 'glowna' : r.rodzaj });
  const wynik: Rysa[] = [wymagane(znane[0], 'rysa')];
  while (wymagane(wynik[0], 'rysa').x - s > 0.3 * s) wynik.unshift(inna(wymagane(wynik[0], 'rysa'), wymagane(wynik[0], 'rysa').x - s));
  for (const r of znane.slice(1)) {
    for (let w = wymagane(wynik.at(-1), 'rysa'); r.x - w.x > 1.5 * s; w = wymagane(wynik.at(-1), 'rysa')) wynik.push(inna(w, w.x + (r.x - w.x) / Math.round((r.x - w.x) / s)));
    // Na styku dwóch serii mogłyby stanąć obok siebie dwie długie.
    if (r.rodzaj === 'glowna' && wymagane(wynik.at(-1), 'rysa').rodzaj === 'glowna') wynik[wynik.length - 1] = { ...wymagane(wynik.at(-1), 'rysa'), rodzaj: 'krotka' };
    wynik.push(r);
  }
  while (wymagane(wynik.at(-1), 'rysa').x + s < L - 0.3 * s) wynik.push(inna(wymagane(wynik.at(-1), 'rysa'), wymagane(wynik.at(-1), 'rysa').x + s));
  return wynik;
}

/** Obrys w metrach: boki po kolei, ich długości, cały obwód i droga od początku do połowy wysokości przedniej ściany. */
function obwodBetonu({ geometria }: Model) {
  const h = geometria.h / 1000;
  const obrys = geometria.obrys.map(({ y, z }) => ({ y: y / 1000, z: z / 1000 }));
  const boki = obrys.map((a, i) => ({ a, b: wymagane(obrys[(i + 1) % obrys.length], 'naroże obrysu') }));
  const dlugosci = boki.map(({ a, b }) => Math.hypot(b.y - a.y, b.z - a.z));
  // Obrys zaczyna się w prawym dolnym narożu i idzie najpierw w górę po przedniej ścianie.
  let doPolowy = 0;
  for (const [i, { a, b }] of boki.entries()) {
    if (a.y <= h / 2 && b.y > h / 2) {
      doPolowy += (element(dlugosci, i) * (h / 2 - a.y)) / (b.y - a.y);
      break;
    }
    doPolowy += element(dlugosci, i);
  }
  return { boki, dlugosci, obwod: dlugosci.reduce((s, v) => s + v, 0), doPolowy };
}

/** Na ile kroków dzielimy jeden obieg spirali. */
const KROKI_ZWOJU = 120;
/** Na filmach przed zniszczeniem 40 do 52°, a przy utwierdzeniu ok. 60° (W17). Dalej wzór na naprężenia sprężyste przestaje opisywać porysowany beton. */
const COT_SPIRALI = { najbardziejStroma: 1 / Math.tan((70 * Math.PI) / 180), najplytsza: 1 / Math.tan((40 * Math.PI) / 180) } as const;

/**
 * Rysa staje w poprzek największego rozciągania. Od samego skręcania biegnie pod 45°, a zginanie prostuje ją tam, gdzie rozciąga beton,
 * i kładzie tam, gdzie go ściska. Wzór na kierunek naprężeń głównych, tuż przed zarysowaniem. Kotangens kąta do osi belki.
 */
function pochylenieSpirali({ geometria: g }: Model, pola: SilyWBelce): (x: number, y: number) => number {
  const opor = wymagane(g.rury(0)[0], 'wartość').oporBetonu;
  return (x, y) => {
    const sigma = (-wMiejscu(pola, (q) => q.sily.M, x) * (y * 1000 - g.yc)) / g.I;
    const tau = Math.abs(wMiejscu(pola, (q) => q.sily.T, x)) / opor;
    const cot = Math.tan(Math.atan2(2 * tau, sigma) / 2);
    return Math.min(Math.max(cot, COT_SPIRALI.najbardziejStroma), COT_SPIRALI.najplytsza);
  };
}

/**
 * Spirale leżą na jednym polu kierunków, więc koniec zwoju na tylnej ścianie trafia dokładnie w początek następnego. Tam, gdzie moment
 * skręcający ma inny znak, biegną w drugą stronę. Zaczynają się też za końcami belki, bo stamtąd wchodzą na nią kolejne zwoje.
 */
function spirale(znane: readonly Rysa[], model: Model, pola: SilyWBelce | null): Rysa[] {
  if (znane.length === 0) return [];
  const { boki, dlugosci, obwod, doPolowy } = obwodBetonu(model);
  const L = model.projekt.belka.dlugosc;
  const krok = obwod / KROKI_ZWOJU;
  const wysokosc = (droga: number): number => {
    let s = ((droga % obwod) + obwod) % obwod;
    for (const [i, dl] of dlugosci.entries()) {
      if (s <= dl) return wymagane(boki[i], 'bok obrysu').a.y + (wymagane(boki[i], 'bok obrysu').b.y - wymagane(boki[i], 'bok obrysu').a.y) * (dl > 0 ? s / dl : 0);
      s -= dl;
    }
    return wymagane(boki[0], 'bok obrysu').a.y;
  };
  const cot = pola ? pochylenieSpirali(model, pola) : () => 1;
  const wBelce = (x: number) => Math.min(Math.max(x, 0), L);
  const znakT = (x: number) => (pola && wMiejscu(pola, (q) => q.sily.T, wBelce(x)) < 0 ? -1 : 1);

  return ([1, -1] as const).flatMap((kier) => {
    const tutaj = znane.filter((r) => znakT(r.x) === kier);
    const srodkowa = tutaj[tutaj.length >> 1];
    if (!srodkowa) return [];
    /** Droga wzdłuż belki od `s0` do `s0` + `ile` kroków po obwodzie, zaczęta w `x`. */
    const idz = (x: number, s0: number, ile: number): number[] => {
      const droga = [0];
      for (let k = 0; k < Math.abs(ile); k++) {
        const ds = Math.sign(ile) * krok;
        droga.push(element(droga, k) + cot(wBelce(x + kier * element(droga, k)), wysokosc(s0 + (k + 0.5) * ds)) * ds);
      }
      return droga;
    };
    const POL = KROKI_ZWOJU / 2;
    const zwoj = (x: number) => [...idz(x, doPolowy, -POL).slice(1).toReversed(), ...idz(x, doPolowy, POL)];
    const nastepna = (x: number, w: 1 | -1) => x + kier * wymagane(idz(x, doPolowy, w * KROKI_ZWOJU).at(-1), 'droga spirali');
    const skok = Math.abs(nastepna(srodkowa.x, 1) - srodkowa.x);
    const rozstaw = tutaj.length > 1 ? (wymagane(tutaj.at(-1), 'rysa').x - wymagane(tutaj[0], 'rysa').x) / (tutaj.length - 1) : skok / 3;
    const ile = Math.max(1, Math.round(skok / Math.max(rozstaw, 0.05)));
    const [od, do_] = [wymagane(tutaj[0], 'rysa').x - skok, wymagane(tutaj.at(-1), 'rysa').x + skok];
    const wynik: number[] = [];
    for (let k = 0; k < ile; k++) {
      const start = srodkowa.x + (k * skok) / ile;
      for (let x = start; x >= od && x <= do_; x = nastepna(x, 1)) wynik.push(x);
      for (let x = nastepna(start, -1); x >= od && x <= do_; x = nastepna(x, -1)) wynik.push(x);
    }
    return wynik.sort((a, b) => a - b).map((x) => ({ ...srodkowa, x, zwoj: zwoj(x) }));
  }).sort((a, b) => a.x - b.x);
}

/**
 * Miejsca rys w belce, której próba nie bada, bo zgina się też w bok. Odstęp bierzemy z obliczeń szerokości rys, a między dwie długie
 * wchodzi jedna krótka. Które z nich widać i jak wysoko sięgają na której ścianie, i tak rozstrzyga shader.
 */
export function rysySchematyczne(model: Model, pola: Pick<PolaStanu, 'x' | 'rozstawRys' | 'rozstawRysSkosnych' | 'sily'>): RysaProby[] {
  const L = model.projekt.belka.dlugosc;
  const najmniejszy = (t: Tablica) => t.reduce((m, v) => (v > 0 && v < m ? v : m), Infinity) / 1000;
  const rzad = (s: number, zrob: (x: number, i: number) => RysaProby[]): RysaProby[] => {
    if (!Number.isFinite(s)) return [];
    const ile = Math.min(Math.max(Math.round(L / s), 1), 160);
    return Array.from({ length: ile }, (_, i) => zrob((L * (i + 0.5)) / ile, i)).flat();
  };
  const wspolne = { pochylenie: 0, mnoznik: 1 } as const;
  const M = pola.sily.M;
  const strony = (['dol', 'gora'] as const).filter((s) => (s === 'dol' ? M.some((v) => v >= -0.05) : M.some((v) => v < -0.05)));
  return [
    ...rzad(najmniejszy(pola.rozstawRys) / 2, (x, i) => strony.map((strona): RysaProby => ({ ...wspolne, x, strona, rodzaj: i % 2 === 0 ? 'glowna' : 'krotka' }))),
    ...rzad(najmniejszy(pola.rozstawRysSkosnych), (x) => {
      const skreca = Math.abs(wMiejscu(pola, (q) => q.sily.T, x)) >= 0.05;
      return [{ ...wspolne, x, strona: wMiejscu(pola, (q) => q.sily.M, x) < 0 ? 'gora' : 'dol', rodzaj: skreca ? 'spiralna' : 'ukosna' }];
    }),
  ];
}

/** Jakie rysy ma teraz belka: od spodu, od góry, ukośne. Ten sam napis znaczy, że nie trzeba dokładać żadnego rodzaju. */
export function rodzajeRys({ rozstawRys, rozstawRysSkosnych, sily: { M, T } }: Pick<PolaStanu, 'rozstawRys' | 'rozstawRysSkosnych' | 'sily'>): string {
  const jest = (t: Tablica) => t.some((v) => v > 0);
  return [jest(rozstawRys) ? `zginanie${M.some((v) => v < -0.05) ? ' gora' : ''}${M.some((v) => v >= -0.05) ? ' dol' : ''}` : '', jest(rozstawRysSkosnych) ? `ukosne${T.some((v) => Math.abs(v) >= 0.05)}` : ''].join();
}

/** Belka bez obciążeń. Dopóki się nie zmieni, rysy stoją w tych samych miejscach. */
const belka = ({ projekt: { belka: b, przekroj, zbrojenie, materialy } }: Model): string => JSON.stringify([b, przekroj, zbrojenie, materialy]);

const PAMIETANE = 40;
const ustalone = new Map<string, Rysa[]>();
let ostatnie: readonly Rysa[] = [];

const maStrzemiona = ({ sekcje }: Model, x: number) => (sekcje.find((s) => x <= s.doX) ?? wymagane(sekcje.at(-1), 'sekcja belki')).strzemiona !== null;

/**
 * Rysy tej belki. Pierwsza próba ustala ich miejsca na stałe. Późniejsza dokłada tylko rodzaj, którego jeszcze nie było, na przykład
 * rysy od góry, gdy siła stanęła na wsporniku. `null` = próba dopiero się liczy, więc zostają miejsca z poprzedniej belki.
 */
export function rysyBelki(model: Model, proba: readonly RysaProby[] | null, pola: SilyWBelce | null = null): readonly Rysa[] {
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
    ...grupa((r) => r.rodzaj === 'spiralna', (nowe) => spirale(nowe, model, pola).filter(swoje)), ...proba.filter(pojedyncza),
  ].map(({ x, strona, rodzaj, zwoj }: Rysa) => ({ x, strona, rodzaj, ...(zwoj ? { zwoj } : {}) }));
  ustalone.delete(klucz);
  ustalone.set(klucz, wynik);

  const [najstarsza] = ustalone.keys();

  if (ustalone.size > PAMIETANE && najstarsza !== undefined) ustalone.delete(najstarsza);
  ostatnie = wynik;
  return wynik;
}

export const rysyZProby = (model: Model, proba: Pick<Proba, 'rysy' | 'kroki'> | null): readonly Rysa[] => rysyBelki(model, proba?.rysy ?? null, proba?.kroki.at(-1)?.pola);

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
  const { prety } = sekcje.find((s) => x <= s.doX) ?? wymagane(sekcje.at(-1), 'sekcja belki');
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
  const { boki, dlugosci, obwod, doPolowy } = obwodBetonu(model);
  /** Droga spirali wzdłuż belki po przejściu `s` metrów obwodu od połowy przedniej ściany. */
  const zwoj = (s: number): number => {
    if (!r.zwoj) return s;
    const u = Math.min(Math.max((s / obwod + 0.5) * KROKI_ZWOJU, 0), KROKI_ZWOJU);
    const a = Math.min(Math.floor(u), KROKI_ZWOJU - 1);
    return element(r.zwoj, a) + (element(r.zwoj, a + 1) - element(r.zwoj, a)) * (u - a);
  };
  const yPretow = poziomPretow(model, r.x, r.strona);
  const ukosna = ksztaltUkosnej(geometria, r.strona, yPretow, maStrzemiona(model, r.x));
  const [yOd, yDo] = r.rodzaj === 'spiralna' ? [-1, h + 1]
    : r.rodzaj === 'ukosna' ? (r.strona === 'dol' ? [yPretow, (1 - NAD_RYSA) * h] : [NAD_RYSA * h, yPretow])
      : r.strona === 'dol' ? [-1, 0.97 * h] : [0.03 * h, h + 1];
  const drzenie = (y: number, z: number, ile: number) => 2 * ile * h * (szum((y + 9) / (0.13 * h), (z + 9) / (0.2 * h), nr) - 0.5);

  let droga = 0;
  return boki.flatMap(({ a, b }, i): Lamana[] => {
    const dl = element(dlugosci, i);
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
          return { dx: r.rodzaj === 'spiralna' ? zwoj(start + dl * t - doPolowy + przesuniecie) : drzenie(y, z, 0.03), y, z };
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
        const [a, b] = [wymagane(punkty[Math.max(k - 1, 0)], 'punkt wykresu'), wymagane(punkty[Math.min(k + 1, punkty.length - 1)], 'punkt wykresu')];
        const k3 = [znak * (b.dx - a.dx), b.y - a.y, b.z - a.z];
        const dl = Math.hypot(...k3);
        for (const bok of [-1, 1]) {
          poz.push(znak * q.dx, q.y, q.z);
          norm.push(0, ny, nz);
          kier.push(wymagane(k3[0], 'wartość') / dl, wymagane(k3[1], 'wartość') / dl, wymagane(k3[2], 'wartość') / dl);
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

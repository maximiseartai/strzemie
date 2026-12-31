/**
 * Geometria przekroju betonowego. Wymiary w mm, y od spodu, z od osi symetrii, a w kątowym od osi środnika.
 *
 * Kształt opisuje jedna funkcja, `opiszKsztalt`: kawałki betonu o prostych bokach, środniki, półki i rury do skręcania.
 * Wszystko inne (pasma do całek, szerokość, obrys, charakterystyki) z tego wynika, więc obliczenia i rysunki 2D i 3D
 * nie mogą się rozejść.
 */
import { ostatni, paryWKolo, trojkiWKolo, wymagane, type Niepusta } from '../krotki.ts';
import type { Przekroj } from '../schemat.ts';
import { rurySkrzynki, ruryOtwartego, rurySrodnika, ruryTrapezu, type PodzialNaRury } from './rury.ts';
import { srodekScinania } from './srodek-scinania.ts';

/** Strona przekroju. Przy zginaniu zwykle ta rozciągana. */
export type Strona = 'dol' | 'gora';

export interface Punkt {
  y: number;
  z: number;
}

/** Zakres w poprzek belki. */
export interface Odcinek {
  od: number;
  do: number;
}

/** Kawałek betonu między dwiema wysokościami, o prostych bokach. W skrzynce ścianki to dwa kawałki obok siebie. */
export interface Kawalek {
  y0: number;
  y1: number;
  /** Boki na wysokości `y0` i `y1`. */
  dol: Odcinek;
  gora: Odcinek;
}

/** Poziomy pas o stałej szerokości, w skrzynce suma ścianek. Skos zastępują schodki o tym samym polu. Tylko do całek naprężeń. */
export interface Pasmo {
  y0: number;
  y1: number;
  b: number;
}

/** Pionowa część przekroju, która przenosi ścinanie. Ma własne strzemiona. */
export interface Srodnik {
  /** Oś środnika. */
  z: number;
  /** Najmniejsza szerokość. */
  b: number;
  /** Szerokość u spodu i u góry belki. Różne tylko w trapezie. */
  bDol: number;
  bGora: number;
}

/** Część przekroju, która wystaje poza środnik. */
export interface Polka {
  strona: Strona;
  /** Zasięg razem ze skosem, więc `y1 - y0` to grubość przy środniku. */
  y0: number;
  y1: number;
  /** Grubość na końcu, bez skosu. */
  grubosc: number;
  /** Pełna szerokość. */
  b: number;
  /** Szerokość każdej części, która wisi po jednej stronie środnika. W skrzynce także połowa płyty między ściankami. */
  wysiegi: number[];
}

/** Poziomy pas o szerokości zmiennej liniowo, dokładny. W skrzynce suma ścianek. */
export interface Pas {
  y0: number;
  y1: number;
  /** Szerokość na wysokości `y0` i `y1`. */
  b0: number;
  b1: number;
}

export interface Geometria {
  pasma: readonly Pasmo[];
  /** Od spodu do góry. Sąsiednie pasy mogą mieć na styku różną szerokość. */
  pasy: readonly Pas[];
  kawalki: Niepusta<Kawalek>;
  h: number;
  /** Najmniejsza szerokość środnika, w skrzynce suma ścianek. */
  bw: number;
  /** Skrajne położenia betonu w poprzek belki. */
  szerokoscCalkowita: Odcinek;
  A: number;
  /** Środek ciężkości od spodu. */
  yc: number;
  I: number;
  /** Środek ciężkości w poprzek belki. Różny od zera tylko w kątowym. */
  zc: number;
  /** Moment bezwładności przy zginaniu w bok i moment dewiacji ∫y·z dA, oba względem środka ciężkości. Dewiacja jest zerem, gdy przekrój ma oś symetrii. */
  Ibok: number;
  D: number;
  /** Wysokość środka ścinania od spodu: siła boczna przyłożona na tej wysokości nie skręca belki. W poprzek leży on zawsze w z = 0. */
  readonly yScinania: number;
  /** Obwód zewnętrzny. */
  u: number;
  /** Obwód, przez który beton wysycha. W skrzynce z połową obwodu otworu, bo wewnątrz powietrze prawie się nie wymienia. */
  uWysychania: number;
  /** Przeciwnie do ruchu wskazówek, gdy z rośnie w prawo, od prawego dolnego naroża. */
  obrys: readonly Punkt[];
  otwor: readonly Punkt[] | null;
  /** Jeden, a w skrzynce dwa. */
  srodniki: Niepusta<Srodnik>;
  /** Puste dla prostokąta i trapezu. */
  polki: readonly Polka[];
  /** Dokładna szerokość betonu na wysokości `y`. Na skoku ta węższa, bo tam naprężenie styczne jest większe. */
  szerokosc(y: number): number;
  /** Pole części nad `y` i jej moment statyczny względem spodu. */
  nad(y: number): { A: number; S: number };
  /** Moment statyczny części nad `y` względem środka ciężkości. */
  S(y: number): number;
  /**
   * Dozwolone podziały na rury zastępcze do skręcania, 6.3.1(3) i 6.3.2(1). Pierwszy nie używa półek.
   * @param cOsi odległość krawędzi betonu od osi prętów podłużnych
   */
  rury(cOsi: number): readonly PodzialNaRury[];
}

/** To, co odróżnia kształty. Reszta `Geometria` jest wspólna. */
interface Ksztalt {
  kawalki: Niepusta<Kawalek>;
  otwor: Punkt[] | null;
  srodniki: Niepusta<Srodnik>;
  polki: Polka[];
  rury: Geometria['rury'];
}

/** Na tyle schodków dzielimy pochyły bok. Przy tej liczbie błąd I i M_Rd jest poniżej 0,05%. */
const SCHODKI = { trapez: 16, skos: 4 } as const;

const wokol = (z: number, b: number): Odcinek => ({ od: z - b / 2, do: z + b / 2 });

const kawalek = (y0: number, y1: number, dol: Odcinek, gora: Odcinek = dol): Kawalek => ({ y0, y1, dol, gora });

const staly = (z: number, b: number): Srodnik => ({ z, b, bDol: b, bGora: b });

function opiszKsztalt(p: Przekroj): Ksztalt {
  switch (p.ksztalt) {
    case 'prostokat':
      return lity(p.b, p.b, p.h);
    case 'trapezowy':
      return lity(p.bd, p.bg, p.h);
    case 'teowy': {
      const wysieg = (p.bf - p.bw) / 2;
      const zPolka = { b: p.bf, zakres: wokol(0, p.bf), wysiegi: [wysieg, wysieg] };
      return zSrodnikiem(p.h, p.bw, { [p.polka]: { ...zPolka, grubosc: p.hf, skos: 0 } });
    }
    case 'katowy': {
      const zakres = p.strona === 'prawa' ? { od: -p.bw / 2, do: p.bf - p.bw / 2 } : { od: p.bw / 2 - p.bf, do: p.bw / 2 };
      return zSrodnikiem(p.h, p.bw, { [p.polka]: { b: p.bf, zakres, wysiegi: [p.bf - p.bw], grubosc: p.hf, skos: 0 } });
    }
    case 'dwuteowy': {
      const polka = (b: number, grubosc: number, skos: number): OpisPolki =>
        ({ b, zakres: wokol(0, b), wysiegi: [(b - p.bw) / 2, (b - p.bw) / 2], grubosc, skos });
      return zSrodnikiem(p.h, p.bw, { dol: polka(p.bd, p.hd, p.skosD), gora: polka(p.bg, p.hg, p.skosG) });
    }
    case 'skrzynkowy':
      return skrzynkowy(p);
    default:
      return p satisfies never;
  }
}

/** Prostokąt i trapez. */
function lity(bDol: number, bGora: number, h: number): Ksztalt {
  return {
    kawalki: [kawalek(0, h, wokol(0, bDol), wokol(0, bGora))],
    otwor: null,
    srodniki: [{ z: 0, b: Math.min(bDol, bGora), bDol, bGora }],
    polki: [],
    rury: bDol === bGora ? (c) => rurySrodnika(bDol, h, c) : (c) => ruryTrapezu(bDol, bGora, h, c),
  };
}

interface OpisPolki {
  b: number;
  zakres: Odcinek;
  wysiegi: number[];
  grubosc: number;
  skos: number;
}

/** Teowy, kątowy i dwuteowy: jeden środnik na całą wysokość i półka na którymś końcu. */
function zSrodnikiem(h: number, bw: number, opis: Partial<Record<Strona, OpisPolki>>): Ksztalt {
  const srodnik = wokol(0, bw);
  const dol = opis.dol;
  const gora = opis.gora;
  const y1 = dol?.grubosc ?? 0;
  const y2 = y1 + (dol?.skos ?? 0);
  const y4 = h - (gora?.grubosc ?? 0);
  const y3 = y4 - (gora?.skos ?? 0);

  const [dolny, ...wyzsze] = [
    ...(dol ? [kawalek(0, y1, dol.zakres), kawalek(y1, y2, dol.zakres, srodnik)] : []), kawalek(y2, y3, srodnik), ...(gora ? [kawalek(y3, y4, srodnik, gora.zakres), kawalek(y4, h, gora.zakres)] : []),
  ].filter((k) => k.y1 > k.y0);

  const wystajace = ([['dol', dol, 0, y2], ['gora', gora, y3, h]] as const).flatMap(([strona, o, y0, doY]) => (o && o.b > bw ? [{ strona, o, y0, doY }] : []));
  const polki = wystajace.map(({ strona, o, y0, doY }): Polka => ({ strona, y0, y1: doY, grubosc: o.grubosc, b: o.b, wysiegi: o.wysiegi }));
  // Rura musi się mieścić w betonie, więc z półki ze skosem bierzemy tylko prostokąt.
  const prostokaty = wystajace.map(({ strona, o }) => ({ strona, grubosc: o.grubosc, zakres: o.zakres }));

  return {
    kawalki: [wymagane(dolny, 'kawałek betonu w przekroju'), ...wyzsze], otwor: null, srodniki: [staly(0, bw)], polki,
    rury: (c) => (prostokaty.length === 0 ? rurySrodnika(bw, h, c) : ruryOtwartego({ bw, h, polki: prostokaty }, c)),
  };
}

function skrzynkowy({ b, h, tw, tg, td, wspornik }: Extract<Przekroj, { ksztalt: 'skrzynkowy' }>): Ksztalt {
  const plyta = wokol(0, b + 2 * wspornik);
  const pusta = 2 * tw < b && tg + td < h;
  if (!pusta) {
    const wysiegi = [wspornik, wspornik];
    return zSrodnikiem(h, b, { gora: { b: b + 2 * wspornik, zakres: plyta, wysiegi, grubosc: tg, skos: 0 } });
  }
  const wewn = b / 2 - tw;
  const osScianki = b / 2 - tw / 2;
  const polowa = (b - 2 * tw) / 2;
  return {
    kawalki: [
      kawalek(0, td, wokol(0, b)),
      kawalek(td, h - tg, { od: -b / 2, do: -wewn }),
      kawalek(td, h - tg, { od: wewn, do: b / 2 }),
      kawalek(h - tg, h, plyta),
    ],
    otwor: [{ y: td, z: wewn }, { y: h - tg, z: wewn }, { y: h - tg, z: -wewn }, { y: td, z: -wewn }],
    srodniki: [staly(-osScianki, tw), staly(osScianki, tw)],
    polki: [
      { strona: 'dol', y0: 0, y1: td, grubosc: td, b, wysiegi: [polowa] },
      { strona: 'gora', y0: h - tg, y1: h, grubosc: tg, b: b + 2 * wspornik, wysiegi: wspornik > 0 ? [polowa, wspornik] : [polowa] },
    ],
    rury: (c) => rurySkrzynki({ b, h, tw, tg, td }, c),
  };
}

// --- Wielkości wspólne dla wszystkich kształtów ---

const dlugosc = (o: Odcinek): number => o.do - o.od;

function pasyZKawalkow(kawalki: readonly Kawalek[]): Pas[] {
  const pasy: Pas[] = [];
  for (const { y0, y1, dol, gora } of kawalki) {
    const [b0, b1] = [dlugosc(dol), dlugosc(gora)];
    const p = pasy.at(-1);
    if (p?.y0 === y0) {
      p.b0 += b0;
      p.b1 += b1;
    } else if (p && p.b0 === p.b1 && p.b1 === b0 && b0 === b1) {
      // Półka o szerokości środnika to dalej ten sam prostokąt.
      p.y1 = y1;
    } else {
      pasy.push({ y0, y1, b0, b1 });
    }
  }
  return pasy;
}

/** Pole, środek ciężkości i własny moment bezwładności trapezu. */
function trapez({ y0, y1, b0, b1 }: Pas): { A: number; y: number; I: number } {
  const wys = y1 - y0;
  const suma = b0 + b1;
  if (suma === 0) return { A: 0, y: y0, I: 0 };
  return {
    A: (suma / 2) * wys,
    y: y0 + (wys * (b0 + 2 * b1)) / (3 * suma),
    I: (wys ** 3 * (b0 * b0 + 4 * b0 * b1 + b1 * b1)) / (36 * suma),
  };
}

function schodki({ y0, y1, b0, b1 }: Pas, ile: number): Pasmo[] {
  if (b0 === b1) return [{ y0, y1, b: b0 }];
  const granica = (i: number) => (i === ile ? y1 : y0 + ((y1 - y0) * i) / ile);
  return Array.from({ length: ile }, (_, i) => ({ y0: granica(i), y1: granica(i + 1), b: b0 + ((b1 - b0) * (i + 0.5)) / ile }));
}

/** Obrys z kawałków: prawym bokiem w górę, lewym w dół. */
function obrysKawalkow(kawalki: readonly Kawalek[]): Punkt[] {
  const poziomy = new Map<number, Niepusta<Kawalek>>();

  for (const k of kawalki) {
    const obok = poziomy.get(k.y0);
    poziomy.set(k.y0, obok ? [...obok, k] : [k]);
  }

  const prawy: Punkt[] = [];
  const lewy: Punkt[] = [];
  for (const [y0, obok] of [...poziomy].sort(([a], [b]) => a - b)) {
    const [{ y1 }] = obok;
    prawy.push({ y: y0, z: Math.max(...obok.map((k) => k.dol.do)) }, { y: y1, z: Math.max(...obok.map((k) => k.gora.do)) });
    lewy.push({ y: y0, z: Math.min(...obok.map((k) => k.dol.od)) }, { y: y1, z: Math.min(...obok.map((k) => k.gora.od)) });
  }
  return bezZbednych([...prawy, ...lewy.reverse()]);
}

/** Usuwa punkty powtórzone i leżące na prostej między sąsiadami. */
function bezZbednych(punkty: Punkt[]): Punkt[] {
  const rozne: Punkt[] = [];
  const naZalamaniach: Punkt[] = [];

  for (const [p, q] of paryWKolo(punkty)) if (p.y !== q.y || p.z !== q.z) rozne.push(p);

  for (const [a, p, b] of trojkiWKolo(rozne)) if (Math.abs((p.y - a.y) * (b.z - p.z) - (p.z - a.z) * (b.y - p.y)) > 1e-9) naZalamaniach.push(p);

  return naZalamaniach;
}

const obwod = (punkty: readonly Punkt[]): number =>
  paryWKolo(punkty).reduce((s, [a, b]) => s + Math.hypot(b.y - a.y, b.z - a.z), 0);

/** Trzy węzły Gaussa na [0, 1]: ścisłe do piątego stopnia, a całki po kawałku o prostych bokach mają najwyżej czwarty. */
const GAUSS = [[0.5 - Math.sqrt(0.15), 5 / 18], [0.5, 8 / 18], [0.5 + Math.sqrt(0.15), 5 / 18]] as const;

/** Suma całek po kawałkach z funkcji wysokości i obu boków. */
const calkaPoKawalkach = (kawalki: readonly Kawalek[], f: (y: number, lewy: number, prawy: number) => number): number =>
  kawalki.reduce((suma, { y0, y1, dol, gora }) => suma + (y1 - y0) * GAUSS.reduce((s, [t, w]) =>
    s + w * f(y0 + (y1 - y0) * t, dol.od + (gora.od - dol.od) * t, dol.do + (gora.do - dol.do) * t), 0), 0);

export function geometriaPrzekroju(p: Przekroj): Geometria {
  const { kawalki, otwor, srodniki, polki, rury } = opiszKsztalt(p);
  const { h } = p;
  const pasy = pasyZKawalkow(kawalki);
  const czesci = pasy.map((pas) => ({ ...trapez(pas), pas }));
  let A = 0;
  let moment = 0;
  for (const c of czesci) {
    A += c.A;
    moment += c.A * c.y;
  }
  const yc = moment / A;
  const I = czesci.reduce((s, c) => s + c.I + c.A * (c.y - yc) ** 2, 0);
  const symetryczny = p.ksztalt !== 'katowy';
  const zc = symetryczny ? 0 : calkaPoKawalkach(kawalki, (_, a, b) => (b * b - a * a) / 2) / A;
  const Ibok = calkaPoKawalkach(kawalki, (_, a, b) => (b ** 3 - a ** 3) / 3) - A * zc * zc;
  const D = symetryczny ? 0 : calkaPoKawalkach(kawalki, (y, a, b) => (y * (b * b - a * a)) / 2) - A * yc * zc;

  const szerokoscPasa = ({ y0, y1, b0, b1 }: Pas, y: number) => b0 + ((b1 - b0) * (y - y0)) / (y1 - y0);
  const nad = (y: number): { A: number; S: number } => {
    let pole = 0;
    let S = 0;

    for (const cala of czesci) {
      const { pas } = cala;

      if (pas.y1 <= y) continue;
      const c = pas.y0 >= y ? cala : trapez({ ...pas, y0: y, b0: szerokoscPasa(pas, y) });
      pole += c.A;
      S += c.A * c.y;
    }

    return { A: pole, S };
  };
  const obrys = obrysKawalkow(kawalki);
  const u = obwod(obrys);
  // Odległość osi prętów jest w belce prawie zawsze jedna, a pytamy o nią w każdej stacji.
  const policzoneRury = new Map<number, ReturnType<Geometria['rury']>>();
  // Środek ścinania liczymy dopiero, gdy ktoś o niego zapyta: zwykła belka zginana w pionie go nie potrzebuje.
  let yScinania: number | null = null;
  return {
    pasma: pasy.flatMap((q) => schodki(q, p.ksztalt === 'trapezowy' ? SCHODKI.trapez : SCHODKI.skos)),
    pasy, kawalki, h,
    bw: srodniki.reduce((s, q) => s + q.b, 0),
    szerokoscCalkowita: { od: Math.min(...obrys.map((q) => q.z)), do: Math.max(...obrys.map((q) => q.z)) },
    A, yc, I, zc, Ibok, D, u,
    get yScinania() {
      // Prostokąt ma go w połowie wysokości z symetrii.
      yScinania ??= p.ksztalt === 'prostokat' ? h / 2
        : srodekScinania(kawalki, { h, najcienszy: Math.min(...srodniki.map((q) => Math.min(q.bDol, q.bGora)), ...polki.map((q) => q.grubosc)), yc, zc, I, Ibok, D });
      return yScinania;
    },
    uWysychania: otwor ? u + obwod(otwor) / 2 : u,
    obrys, otwor, srodniki, polki, nad,
    szerokosc: (y) => pasy.reduce((b, q) => (y >= q.y0 && y <= q.y1 ? Math.min(b, szerokoscPasa(q, y)) : b), Infinity),
    S: (y) => {
      const { A: pole, S } = nad(y);
      return S - pole * yc;
    },
    rury(cOsi) {
      let wynik = policzoneRury.get(cOsi);
      if (!wynik) policzoneRury.set(cOsi, (wynik = rury(cOsi)));
      return wynik;
    },
  };
}

// --- Miejsce na pręty i strzemiona ---

/** Bok pochylony o `m` (przyrost z na przyrost y): o tyle razy większy odstęp w poziomie daje ten sam odstęp prostopadły. */
const wPoziomie = (m: number): number => Math.sqrt(1 + m * m);

/** Zakres środnika na wysokości `y`, odsunięty od obu boków o `odstep`. Gdy środnik jest za wąski, zostaje sama jego oś. */
export function zakresSrodnika({ z, bDol, bGora }: Srodnik, h: number, y: number, odstep: number): Odcinek {
  const m = (bGora - bDol) / 2 / h;
  const polowa = Math.max(0, bDol / 2 + m * y - odstep * wPoziomie(m));
  return { od: z - polowa, do: z + polowa };
}

/**
 * Odcinki betonu na wysokości `y`, w których może leżeć pręt, odsunięte od boków o `odstep`. W bardzo niskiej belce z grubą otuliną pręt
 * wypada poza przekrój. Dostaje wtedy miejsce z najbliższej krawędzi, a że się nie mieści, mówią sprawdzenia.
 */
export function zakresyZ(g: Geometria, poza: number, zasieg: 'srodnik' | 'polka', odstep: number): Odcinek[] {
  const y = Math.min(Math.max(poza, g.kawalki[0].y0), ostatni(g.kawalki).y1);

  if (zasieg === 'srodnik') return g.srodniki.map((s) => zakresSrodnika(s, g.h, y, odstep));
  const naWysokosci = g.kawalki.filter((k) => y >= k.y0 && y <= k.y1);
  // Na granicy kawałków liczy się ten węższy.
  const { y0 } = naWysokosci.reduce((a, b) => (Math.min(dlugosc(b.dol), dlugosc(b.gora)) < Math.min(dlugosc(a.dol), dlugosc(a.gora)) ? b : a));
  return naWysokosci.filter((k) => k.y0 === y0).map((k) => {
    const t = (y - k.y0) / (k.y1 - k.y0);
    const bok = (a: number, b: number) => ({ z: a + (b - a) * t, odstep: odstep * wPoziomie((b - a) / (k.y1 - k.y0)) });
    const lewy = bok(k.dol.od, k.gora.od);
    const prawy = bok(k.dol.do, k.gora.do);
    const [od, dokad] = [lewy.z + lewy.odstep, prawy.z - prawy.odstep];
    return od <= dokad ? { od, do: dokad } : { od: (lewy.z + prawy.z) / 2, do: (lewy.z + prawy.z) / 2 };
  });
}

/** Naroża osi strzemienia każdego środnika, w kolejności obrysu. `odstep` to otulina i pół średnicy strzemienia. */
export function strzemionaSrodnikow({ srodniki, h }: Geometria, odstep: number): Punkt[][] {
  return srodniki.map((s) => {
    const dol = zakresSrodnika(s, h, odstep, odstep);
    const gora = zakresSrodnika(s, h, h - odstep, odstep);
    return [{ y: odstep, z: dol.do }, { y: h - odstep, z: gora.do }, { y: h - odstep, z: gora.od }, { y: odstep, z: dol.od }];
  });
}

/** Naroża osi zamkniętego strzemienia każdej półki. Skos zostaje poza strzemieniem. */
export function strzemionaPolek({ polki, kawalki }: Geometria, odstep: number): Punkt[][] {
  return polki.map(({ strona }) => {
    const { y0, y1, dol } = strona === 'dol' ? kawalki[0] : ostatni(kawalki);
    const [dolny, gorny, lewy, prawy] = [y0 + odstep, y1 - odstep, dol.od + odstep, dol.do - odstep];
    return [{ y: dolny, z: prawy }, { y: gorny, z: prawy }, { y: gorny, z: lewy }, { y: dolny, z: lewy }];
  });
}

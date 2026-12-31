/** Linie wymiarowe zaznaczonego klocka: gdzie stoją, za który koniec się ciągnie i co z tego wynika. Bez Reacta. */
import { ramkaKlocka, srodekWielokata, ulozPunkt, wymiaryKlocka, type Klocek, type KsztaltKlocka, type XY } from '@strzemie/silnik';
import { klocekZ, kotwica, przyklejonyWymiar, wolnaGora, wymiar, zmienKsztalt, zWymiarem, type KluczWymiaru } from './uklad.ts';
import { paryWKolo, wymagane } from '@strzemie/silnik/krotki';

export interface LiniaWymiaru {
  klucz: KluczWymiaru;
  /** Koniec, który stoi, i koniec z uchwytem, mm. */
  od: XY;
  do: XY;
  /** Kierunek od klocka na zewnątrz. */
  bok: XY;
  /** O ile rośnie wymiar, gdy uchwyt odsunie się o 1 mm. */
  mnoznik: number;
}

/** Punkty we własnym układzie klocka, wokół jego środka. */
interface Opis {
  klucz: KluczWymiaru;
  od: XY;
  do: XY;
  bok: XY;
  /** Ile szerokości klocka przybywa na 1 mm wymiaru. 0 = wymiar nie zmienia obrysu. */
  naSzerokosc: number;
}

function opisy(k: KsztaltKlocka): Opis[] {
  const { b, h } = wymiaryKlocka(k);
  const [x, y] = [b / 2, h / 2];
  const wDol = { x: 0, y: -1 };
  const szerokosc = (klucz: KluczWymiaru): Opis => ({ klucz, od: { x: -x, y: -y }, do: { x, y: -y }, bok: wDol, naSzerokosc: 1 });
  const wysokosc: Opis = { klucz: 'h', od: { x: -x, y: -y }, do: { x: -x, y }, bok: { x: -1, y: 0 }, naSzerokosc: 1 };
  switch (k.rodzaj) {
    case 'prostokat': return [szerokosc('b'), wysokosc];
    case 'trojkat': return [szerokosc('b'), wysokosc, { klucz: 'wierzcholek', od: { x: -x, y }, do: { x: k.wierzcholek - x, y }, bok: { x: 0, y: 1 }, naSzerokosc: 0 }];
    case 'kolo': return [szerokosc('d')];
    case 'polkole': return [{ klucz: 'r', od: { x: 0, y: -y }, do: { x, y: -y }, bok: wDol, naSzerokosc: 2 }];
    case 'cwiercKole': return [szerokosc('r')];
    case 'wielokat': case 'profil': return [];
    default: return k satisfies never;
  }
}

const roznica = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y });
const kierunek = (k: Klocek, w: XY): XY => roznica(ulozPunkt({ ...k, x: 0, y: 0 }, w), { x: 0, y: 0 });

/** Uchwyt stoi zawsze przy tym końcu, który się ruszy. Drugi trzyma się tego, do czego klocek przylega. */
export function linieWymiarow(klocki: readonly Klocek[], k: Klocek): LiniaWymiaru[] {
  const stoi = k.obrot % 90 === 0 ? kotwica(klocki, k.id) : null;
  const naGore = k.ksztalt.rodzaj === 'prostokat' && k.obrot === 0 && wolnaGora(klocki, k);
  return opisy(k.ksztalt).map((opis) => {
    const przelozony = naGore && opis.klucz === 'b';
    const { klucz, od, do: dokad, bok, naSzerokosc } = przelozony ? { ...opis, od: { x: opis.od.x, y: -opis.od.y }, do: { x: opis.do.x, y: -opis.do.y }, bok: { x: 0, y: 1 } } : opis;
    const u = kierunek(k, roznica(dokad, od));
    const poziomy = Math.abs(u.x) > Math.abs(u.y);
    const strona = !stoi || naSzerokosc === 0 ? 'srodek' : poziomy ? stoi.x : stoi.y;
    const naPlus = strona === 'lewo' || strona === 'dol';
    const odwrocic = strona !== 'srodek' && (poziomy ? u.x > 0 : u.y > 0) !== naPlus;
    // Odbity koniec leży po przeciwnej stronie środka klocka, na tej samej linii.
    const wzdluzX = Math.abs(dokad.x - od.x) > Math.abs(dokad.y - od.y);
    const lustro = (p: XY): XY => (odwrocic ? (wzdluzX ? { x: -p.x, y: p.y } : { x: p.x, y: -p.y }) : p);
    return {
      klucz, od: ulozPunkt(k, lustro(od)), do: ulozPunkt(k, lustro(dokad)), bok: kierunek(k, bok),
      mnoznik: naSzerokosc === 0 ? 1 : (strona === 'srodek' ? 2 : 1) / naSzerokosc,
    };
  });
}

/** Klocki po przeciągnięciu uchwytu o (dx, dy) mm od miejsca, w którym został chwycony. @param prog jak w `przyklej` */
export function poCiagnieciu(wzor: readonly Klocek[], id: string, l: LiniaWymiaru, { x: dx, y: dy }: XY, prog: number): Klocek[] {
  const k = klocekZ(wzor, id);
  const dl = Math.hypot(l.do.x - l.od.x, l.do.y - l.od.y) || 1;
  // Uchwyt wierzchołka, który stoi nad lewym końcem podstawy, nie ma jeszcze odcinka, więc kierunek bierze z obrotu.
  const u = l.klucz === 'wierzcholek' ? kierunek(k, { x: 1, y: 0 }) : { x: (l.do.x - l.od.x) / dl, y: (l.do.y - l.od.y) / dl };
  const ruch = dx * u.x + dy * u.y;
  const surowa = wymiar(k.ksztalt, l.klucz) + ruch * l.mnoznik;
  const wierzcholek = l.klucz === 'wierzcholek';
  let wartosc = prog > 0 ? Math.round(surowa) : Math.round(surowa * 10) / 10;
  if (wierzcholek && k.ksztalt.rodzaj === 'trojkat') {
    const { b } = k.ksztalt;
    // Kąt prosty i trójkąt równoramienny to dwa najczęstsze, więc wierzchołek sam na nie trafia.
    wartosc = [0, b / 2, b].find((c) => prog > 0 && Math.abs(c - surowa) <= prog) ?? wartosc;
  } else {
    const poziomy = Math.abs(u.x) > Math.abs(u.y);
    if (k.obrot % 90 === 0 && prog > 0) {
      const krawedz = poziomy ? l.do.x + ruch * u.x : l.do.y + ruch * u.y;
      wartosc = przyklejonyWymiar({ wartosc: surowa, krawedz, znak: (poziomy ? u.x : u.y) / l.mnoznik, os: poziomy ? 'x' : 'y' }, wzor.filter((q) => q.id !== id), prog);
    }
    wartosc = Math.max(wartosc, prog > 0 ? 1 : 0.1);
  }
  return zmienKsztalt(wzor, id, zWymiarem(k.ksztalt, l.klucz, wartosc));
}

// ---------------------------------------------------------------- wielokąt

/** Wierzchołki wielokąta na swoich miejscach. */
export function wierzcholki(k: Klocek): XY[] {
  if (k.ksztalt.rodzaj !== 'wielokat') return [];
  const c = srodekWielokata(k.ksztalt);
  return k.ksztalt.punkty.map((p) => ulozPunkt(k, roznica(p, c)));
}

/** Punkt z rysunku w układzie, w którym zapisany jest wielokąt. */
function doWlasnego(k: Klocek, p: XY): XY {
  const c = srodekWielokata(k.ksztalt);
  const [ex, ey] = [kierunek(k, { x: 1, y: 0 }), kierunek(k, { x: 0, y: 1 })];
  const d = roznica(p, k);
  const z = (v: number) => Math.round(v * 1e6) / 1e6;
  return { x: z(d.x * ex.x + d.y * ex.y + c.x), y: z(d.x * ey.x + d.y * ey.y + c.y) };
}

/** Wielokąt z innymi wierzchołkami. Te, które się nie zmieniły, zostają na swoim miejscu, choć środek jest już gdzie indziej. */
function zPunktami(k: Klocek, punkty: XY[]): Klocek {
  const ksztalt: KsztaltKlocka = { rodzaj: 'wielokat', punkty };
  return { ...k, ...ulozPunkt(k, roznica(srodekWielokata(ksztalt), srodekWielokata(k.ksztalt))), ksztalt };
}

export function zWierzcholkiem(k: Klocek, i: number, p: XY): Klocek {
  if (k.ksztalt.rodzaj !== 'wielokat') return k;
  return zPunktami(k, k.ksztalt.punkty.map((q, j) => (j === i ? doWlasnego(k, p) : q)));
}
/** Nowy wierzchołek w środku boku, który zaczyna się w punkcie `i`. */
export function zNowymWierzcholkiem(k: Klocek, i: number): Klocek {
  if (k.ksztalt.rodzaj !== 'wielokat') return k;
  const { punkty } = k.ksztalt;
  const [a, b] = wymagane(paryWKolo(punkty)[i], 'bok wielokąta');

  return zPunktami(k, [...punkty.slice(0, i + 1), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ...punkty.slice(i + 1)]);
}
export function bezWierzcholka(k: Klocek, i: number): Klocek {
  if (k.ksztalt.rodzaj !== 'wielokat' || k.ksztalt.punkty.length <= 3) return k;
  return zPunktami(k, k.ksztalt.punkty.filter((_, j) => j !== i));
}

/** Odległość lewego dolnego rogu klocka od rogu przekroju. */
export function odleglosci(k: Klocek, rog: { x0: number; y0: number }): { odLewej: number; odDolu: number } {
  const r = ramkaKlocka(k);
  return { odLewej: r.x0 - rog.x0 || 0, odDolu: r.y0 - rog.y0 || 0 };
}

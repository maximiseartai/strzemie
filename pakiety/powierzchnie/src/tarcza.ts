/** Tarcza od dokumentu do naprężeń i reakcji. Macierz rozkłada się raz, a każdy układ obciążeń to potem jedno szybkie rozwiązanie. */
import { betonKlasy, betonZKruszywem, type Uwaga } from '@strzemie/silnik';
import {
  calkujPoBokach, dodajCiezar, macierzeElementow, naprezenia, NA_ELEMENT, ruchyElementow, RUCHOW, type Sprezystosc,
} from './mes/tarcza.ts';
import { kolejnoscWezlow, niezrownowazone, podporaSredniej, rozloz, ruchyOd, type Rozklad, type Wklad } from './mes/rownania.ts';
import { rozkladWzdluz, ruchyBezOporu, srodekSil, sztywnoscWiezi, SZTYWNA, type Blokada, type RozkladReakcji } from './mes/wspolne.ts';
import { bladKsztaltu, type PodporaTarczy, type Punkt, type Tarcza } from './schemat.ts';
import { krawedzieKsztaltu, naKrawedzi, zakresNaKrawedzi, zbudujSiatke, type Bok, type Krawedz, type Siatka } from './siatka/index.ts';

const KIERUNKI = ['x', 'y'] as const;

/** Podpora tak, jak widzi ją siatka. */
interface PodporaNaSiatce {
  podpora: PodporaTarczy;
  boki: Bok[];
  /** Udział każdego węzła w średnim przesunięciu podkładki, tylko przy słupie. */
  udzial: Map<number, number>;
  /** Sztywność w obu kierunkach. Nieskończoność = zablokowana. */
  sztywnosc: [number, number];
}

export interface PoliczonaTarcza {
  ok: true;
  praca: 'tarcza';
  dokument: Tarcza;
  siatka: Siatka;
  sprezystosc: Sprezystosc;
  uwagi: Uwaga[];
  /** Siły w węzłach od każdego przypadku ze współczynnikiem 1, kN. */
  obciazenia: Float64Array[];
  podpory: PodporaNaSiatce[];
  rozklad: Rozklad;
  elementy: Int32Array;
  macierze: Float64Array;
}

/** Powierzchnia, której nie da się policzyć, to zwykły wynik z powodem. `ruch` ma ta, która nie stoi: przesunięcie i obrót całości. */
export interface NiePoliczona {
  ok: false;
  uwagi: Uwaga[];
  ruch: { x: number; y: number; obrot: number; wokol: Punkt } | null;
}

export interface ReakcjaTarczy {
  idPodpory: string;
  /** kN, z jaką podpora działa na ścianę: w prawo i w górę. */
  x: number;
  y: number;
  /** Gdzie działa wypadkowa pionowa, m. */
  miejsce: Punkt;
  /** Nacisk wzdłuż krawędzi, kN/m, w obu kierunkach. */
  rozkladX: RozkladReakcji;
  rozkladY: RozkladReakcji;
}

/** Jeden układ obciążeń. Wewnątrz m i kN/m², a `poleTarczy` oddaje mm i MPa. */
export interface StanTarczy {
  /** Przesunięcia węzłów: x, y. */
  ruch: Float64Array;
  /** σ_x, σ_y, τ_xy w węzłach. */
  naprezenia: Float64Array;
  reakcje: ReakcjaTarczy[];
  /** Ile brakuje do równowagi całości względem największej siły. */
  niedokladnosc: number;
}

export interface OpcjeObliczen {
  /** Ile razy krótsze boki trójkątów niż zwykle. Brak = 1. */
  gestosc?: number;
}

const blad = (tresc: string, pole = ''): NiePoliczona => ({ ok: false, uwagi: [{ poziom: 'blad', pole, tresc }], ruch: null });

export const modulBetonu = ({ materialy: { beton, rodzajKruszywa = 'kwarcyt' } }: Pick<Tarcza, 'materialy'>): number => betonZKruszywem(betonKlasy(beton), rodzajKruszywa).Ecm;

export function policzTarcze(p: Tarcza, { gestosc = 1 }: OpcjeObliczen = {}): PoliczonaTarcza | NiePoliczona {
  const zlyKsztalt = bladKsztaltu(p);
  if (zlyKsztalt) return blad(zlyKsztalt, 'obrys');
  const stoi = czyStoi(p, krawedzieKsztaltu(p));
  if (stoi) return stoi;
  const siatka = zbudujSiatke(p, gestosc);
  const sprezystosc: Sprezystosc = { E: 1000 * modulBetonu(p), ni: p.materialy.poisson ?? 0.2, t: p.grubosc / 1000 };
  const zablokowane = new Uint8Array(RUCHOW * siatka.x.length);
  const dodatkowe: Wklad[] = [];
  const podpory = p.podpory.map((v): PodporaNaSiatce => {
    const boki = bokiW(siatka, v);
    const sztywnosc: [number, number] = [sztywnoscWiezi(v.x), sztywnoscWiezi(v.y)];
    const udzial = new Map<number, number>();
    if (v.rodzaj === 'slup') {
      const szerokosc = boki.at(-1)!.do - boki[0]!.od;
      calkujPoBokach(boki, (w, waga) => udzial.set(w, (udzial.get(w) ?? 0) + waga / szerokosc));
    }
    KIERUNKI.forEach((_, k) => {
      const s = sztywnosc[k]!;
      if (s === 0) return;
      if (v.rodzaj === 'slup') {
        const ruchy = Int32Array.from(udzial.keys(), (w) => 2 * w + k);
        dodatkowe.push(podporaSredniej(ruchy, Float64Array.from(udzial.values()), s === Infinity ? SZTYWNA * sprezystosc.E * sprezystosc.t : s));
      } else if (s === Infinity) for (const b of boki) for (const w of [b.a, b.srodek, b.b]) zablokowane[2 * w + k] = 1;
      else for (const b of boki) dodatkowe.push(sprezynaBoku(b, k, s));
    });
    return { podpora: v, boki, udzial, sztywnosc };
  });
  const elementy = ruchyElementow(siatka);
  const macierze = macierzeElementow(siatka, sprezystosc);
  const rozklad = rozloz(kolejnoscWezlow(siatka, true), RUCHOW, zablokowane, elementy, NA_ELEMENT, macierze, dodatkowe);
  if (!rozklad) return blad('Ściana się nie trzyma. Dodaj podporę.', 'podpory');
  return { ok: true, praca: 'tarcza', dokument: p, siatka, sprezystosc, uwagi: [], obciazenia: silyPrzypadkow(p, siatka), podpory, rozklad, elementy, macierze };
}

const bokiW = (siatka: Siatka, v: { krawedz: string } & Parameters<typeof zakresNaKrawedzi>[0]): Bok[] => {
  const i = siatka.krawedzie.findIndex((k) => k.id === v.krawedz);
  const [od, dokad] = zakresNaKrawedzi(v, siatka.krawedzie[i]!.dlugosc);
  return siatka.brzeg[i]!.filter((b) => (b.od + b.do) / 2 > od && (b.od + b.do) / 2 < dokad);
};

/** Krawędź na sprężynach: s·∫N·Nᵀ na jednym boku. */
function sprezynaBoku(b: Bok, k: number, s: number): Wklad {
  const l = ((b.do - b.od) * s) / 30;
  return { ruchy: Int32Array.of(2 * b.a + k, 2 * b.srodek + k, 2 * b.b + k), k: Float64Array.of(4 * l, 2 * l, -l, 2 * l, 16 * l, 2 * l, -l, 2 * l, 4 * l) };
}

/** Siły na ścianę na metr krawędzi w obu kierunkach. */
export const kierunek = (pochylenie = 0): [number, number] => { const a = (pochylenie * Math.PI) / 180; return [Math.sin(a), -Math.cos(a)]; };

function silyPrzypadkow(p: Tarcza, siatka: Siatka): Float64Array[] {
  return p.przypadki.map((przypadek) => {
    const f = new Float64Array(RUCHOW * siatka.x.length);
    if (przypadek.ciezarWlasny) dodajCiezar(siatka, (p.materialy.ciezar * p.grubosc) / 1000, f);
    for (const o of p.obciazenia) {
      if (o.przypadek !== przypadek.id) continue;
      const boki = bokiW(siatka, o);
      const [od, dokad] = [boki[0]!.od, boki.at(-1)!.do];
      const [kx, ky] = kierunek(o.pochylenie);
      const q = o.rodzaj === 'sila' ? () => o.P / (dokad - od) : (s: number) => o.q + (((o.q2 ?? o.q) - o.q) * (s - od)) / (dokad - od);
      calkujPoBokach(boki, (w, waga, s) => { f[2 * w]! += waga * q(s) * kx; f[2 * w + 1]! += waga * q(s) * ky; });
    }
    return f;
  });
}

/** Czy podpory trzymają ścianę jako jedną bryłę. */
function czyStoi(p: Tarcza, krawedzie: Krawedz[]): NiePoliczona | null {
  const [cx, cy] = [p.obrys.reduce((s, n) => s + n.x, 0) / p.obrys.length, p.obrys.reduce((s, n) => s + n.y, 0) / p.obrys.length];
  const R = Math.max(...p.obrys.map((n) => Math.hypot(n.x - cx, n.y - cy)));
  const blokady = p.podpory.flatMap((v): Blokada[] => {
    const k = krawedzie.find((q) => q.id === v.krawedz)!;
    const [od, dokad] = zakresNaKrawedzi(v, k.dlugosc);
    return (v.rodzaj === 'slup' ? [(od + dokad) / 2] : [od, dokad]).map((s) => naKrawedzi(k, s)).flatMap(({ x, y }) => [
      ...(v.x === 'wolny' ? [] : [[1, 0, (cy - y) / R] as const]), ...(v.y === 'wolny' ? [] : [[0, 1, (x - cx) / R] as const]),
    ]);
  });
  const [w, ...reszta] = ruchyBezOporu(blokady);
  if (!w) return null;
  const [x, y, obrot] = [w[0]!, w[1]!, w[2]! / R];
  const wokol = Math.abs(w[2]!) > 1e-6 ? { x: cx - y / obrot, y: cy + x / obrot } : { x: cx, y: cy };
  const bezPoziomu = p.podpory.every((v) => v.x === 'wolny');
  const tresc = p.podpory.length === 0 ? 'Ściana nie ma żadnej podpory.'
    : bezPoziomu ? 'Ściana może odjechać w bok, bo żadna podpora nie trzyma jej w poziomie.'
      : reszta.length > 0 || Math.abs(w[2]!) > 1e-6 ? 'Ściana może się przewrócić. Dodaj drugą podporę, która trzyma ją w pionie.'
        : 'Ściana może się przesunąć, bo w jednym kierunku nic jej nie trzyma.';
  return { ok: false, uwagi: [{ poziom: 'blad', pole: 'podpory', tresc }], ruch: { x, y, obrot, wokol } };
}

/** @param mnozniki przy każdym przypadku, w kolejności `dokument.przypadki` */
export function stanTarczy(w: PoliczonaTarcza, mnozniki: readonly number[]): StanTarczy {
  const { siatka, podpory, elementy, macierze } = w;
  const f = new Float64Array(RUCHOW * siatka.x.length);
  w.obciazenia.forEach((o, i) => { const m = mnozniki[i]!; if (m !== 0) for (let j = 0; j < f.length; j++) f[j]! += m * o[j]!; });
  const ruch = ruchyOd(w.rozklad, f);
  const r = niezrownowazone(elementy, NA_ELEMENT, macierze, ruch, f);
  // Wspólny węzeł dwóch podpór oddaje siłę tylko pierwszej.
  const oddane = new Set<number>();
  const reakcje = podpory.map(({ podpora, boki, udzial, sztywnosc }): ReakcjaTarczy => {
    const wezly = [...new Set(boki.flatMap((b) => [b.a, b.srodek, b.b]))];
    const [sx, sy] = KIERUNKI.map((_, k): Map<number, number> => {
      const s = sztywnosc[k]!;
      if (s === 0) return new Map();
      if (podpora.rodzaj === 'slup') {
        let srednia = 0;
        for (const [v, c] of udzial) srednia += c * ruch[2 * v + k]!;
        const R = -srednia * (s === Infinity ? SZTYWNA * w.sprezystosc.E * w.sprezystosc.t : s);
        return new Map([...udzial].map(([v, c]) => [v, R * c]));
      }
      if (s === Infinity) return new Map(wezly.flatMap((v) => { const i = 2 * v + k; if (oddane.has(i)) return []; oddane.add(i); return [[v, r[i]!]]; }));
      const sily = new Map(wezly.map((v) => [v, 0]));
      for (const b of boki) {
        const { ruchy, k: m } = sprezynaBoku(b, k, s);
        [b.a, b.srodek, b.b].forEach((v, i) => sily.set(v, sily.get(v)! - [0, 1, 2].reduce((suma, j) => suma + m[3 * i + j]! * ruch[ruchy[j]!]!, 0)));
      }
      return sily;
    }) as [Map<number, number>, Map<number, number>];
    const suma = (m: Map<number, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    return {
      idPodpory: podpora.id, x: suma(sx), y: suma(sy),
      miejsce: srodekSil(wezly.map((v) => ({ x: siatka.x[v]!, y: siatka.y[v]!, F: sy.get(v) ?? 0 }))),
      rozkladX: rozkladWzdluz(boki, (v) => sx.get(v) ?? 0, true), rozkladY: rozkladWzdluz(boki, (v) => sy.get(v) ?? 0, true),
    };
  });
  let [X, Y, najwieksza] = [0, 0, 0];
  for (let i = 0; i < f.length; i += 2) { X += f[i]!; Y += f[i + 1]!; najwieksza += Math.abs(f[i]!) + Math.abs(f[i + 1]!); }
  for (const v of reakcje) { X += v.x; Y += v.y; }
  return { ruch, naprezenia: naprezenia(siatka, w.sprezystosc, ruch), reakcje, niedokladnosc: najwieksza > 0 ? Math.hypot(X, Y) / najwieksza : 0 };
}

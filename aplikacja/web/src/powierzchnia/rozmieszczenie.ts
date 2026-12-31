/**
 * Co i gdzie stoi na rysunku: podpory, obciążenia, wymiary i ich podpisy, w pikselach. Z jednego rozmieszczenia korzysta rysunek i chwytanie,
 * więc trafia się zawsze w to, co widać.
 */
import { krawedzieKsztaltu, kierunek, naKrawedzi, zakresNaKrawedzi, type Krawedz, type Otwor, type Powierzchnia, type Punkt } from '@strzemie/powierzchnie';
import { grot } from '../schemat/ksztalty.ts';
import { znakPodpory, type Znak } from '../schemat/symbole.ts';
import { PISMO, poleTekstu, szerokoscTekstu, type PodpisWMiejscu, type PoleTekstu } from '../ui/etykiety.ts';
import { rzutKierunku, zUkosa, osieKamery, type Kamera, type Px } from '../kamera/rzut.ts';
import { bezZer, type Kotwica } from '../uklad/rozmieszczenie.ts';
import { jestPozioma } from '@strzemie/edycja/powierzchnia-wynik';
import { krawedz, linie, naZewnatrz, obszar, obszarOtworu, type Obciazenie, type Podpora } from '@strzemie/edycja/powierzchnia';
import { naEkran, wSwiat, type NaEkran } from './przestrzen.ts';
import { wPare, wymagane } from '@strzemie/silnik/krotki';
import { obciazeniaZ, podporyZ } from './czesci.ts';

export interface Pole { x0: number; y0: number; x1: number; y1: number }
export type CelPodpisu =
  | { co: 'wartosc'; id: string }
  | { co: 'wymiar'; os: 'x' | 'y'; odcinek: number; wartosc: number }
  | { co: 'otwor'; id: string; pole: 'x' | 'y' | 'b' | 'h' | 'doPrawej' | 'doGory'; wartosc: number };
export interface Podpis { klucz: string; x: number; y: number; tekst: string; kotwica: Kotwica; cel: CelPodpisu; pole: Pole }
type Odcinek = readonly [number, number, number, number];

export interface RysunekPodpory { id: string; kreski: string; cienkie: string; znak: { transform: string; znak: Znak } | null; /** Gdzie stoi podpis z reakcją i w którą stronę od krawędzi. */ podpis: Px; pole: Pole }
export interface RysunekObciazenia { id: string; pasmo: string; cienkie: string; grube: string; groty: string; pole: Pole }
export interface Rozmieszczenie {
  podpory: RysunekPodpory[];
  obciazenia: RysunekObciazenia[];
  wymiary: { linie: Odcinek[]; kreski: Odcinek[] };
  podpisy: Podpis[];
}

const n = (v: number): number => Math.round(v * 10) / 10 + 0;
const M = ([x, y]: Px): string => `M${n(x)} ${n(y)}`;
const L = ([x, y]: Px): string => `L${n(x)} ${n(y)}`;
const wokol = (px: readonly Px[], luz: number): Pole => ({ x0: Math.min(...px.map((q) => q[0])) - luz, x1: Math.max(...px.map((q) => q[0])) + luz, y0: Math.min(...px.map((q) => q[1])) - luz, y1: Math.max(...px.map((q) => q[1])) + luz });

function podpis(klucz: string, x: number, y: number, tekst: string, kotwica: Kotwica, cel: CelPodpisu): Podpis {
  const szer = szerokoscTekstu(tekst, PISMO);
  const x0 = kotwica === 'middle' ? x - szer / 2 : kotwica === 'start' ? x : x - szer;
  return { klucz, x, y, tekst, kotwica, cel, pole: { x0: x0 - 7, x1: x0 + szer + 7, y0: y - 17, y1: y + 8 } };
}

/** @param wysokosc o ile płyta w tym miejscu jest wygięta na obrazie, m */
export function rozmiesc(p: Powierzchnia, k: Kamera, waski: boolean, pokazany: string | null, wysokosc: (q: Punkt) => number = () => 0): Rozmieszczenie {
  if (p.obrys.length === 0) return { podpory: [], obciazenia: [], wymiary: { linie: [], kreski: [] }, podpisy: [] };
  const E = naEkran(p, k);
  const podpory = p.podpory.flatMap((v) => podpora(p, k, E, v, waski));
  const { rysunki, podpisy } = obciazenia(p, k, E, wysokosc);
  const wym = wymiary(p, k, E, waski, podpisy);
  const otwor = pokazany ? p.otwory.find((o) => o.id === pokazany) : undefined;
  const wOtworze = otwor ? wymiaryOtworu(p, E, otwor) : null;
  return {
    podpory, obciazenia: rysunki, podpisy: [...wym.podpisy, ...podpisy, ...(wOtworze?.podpisy ?? [])],
    wymiary: { linie: [...wym.linie, ...(wOtworze?.linie ?? [])], kreski: [...wym.kreski, ...(wOtworze?.kreski ?? [])] },
  };
}

export const POL_REAKCJI = 40;

const POL_REAKCJI_W_BOK = 54;

export const WIERSZE_REAKCJI = { pierwszy: 4, nastepnaSila: 22, nitki: { duzy: 17, waski: 15 } } as const;

function poleReakcji({ podpis: [x, y] }: RysunekPodpory, waski: boolean, takzeWBok: boolean): PoleTekstu {
  const { pierwszy, nastepnaSila, nitki } = WIERSZE_REAKCJI;
  const nizej = nitki[waski ? 'waski' : 'duzy'];
  const pol = takzeWBok ? POL_REAKCJI_W_BOK : POL_REAKCJI;

  return { x0: x - pol, x1: x + pol, y0: y + pierwszy - PISMO, y1: y + pierwszy + nizej + (takzeWBok ? nastepnaSila + nizej : 0) + 3 };
}

export const silaWNarozuOpisana = (k: Kamera, waski: boolean): boolean => !(waski && zUkosa(k));

export function podpisSilyWNarozu(p: Powierzchnia, k: Kamera, [x, y]: Px, naroze: Punkt, tekst: string): PodpisWMiejscu {
  const { x0, y0 } = obszar(p.obrys);
  const obok: Px = [x + (naroze.x > x0 + 0.1 ? -30 : 30), y + (naroze.y > y0 + 0.1 ? 22 : -4)];
  const [px, py] = zUkosa(k) ? [x, y - 46] : obok;

  return { x: px, y: py, tekst, kotwica: 'middle' };
}

const NAJDLUZSZA_SILA_W_NAROZU = '000,0\u202fkN';

export function napisyPowierzchni(p: Powierzchnia, k: Kamera, waski: boolean): PoleTekstu[] {
  const { podpisy, podpory } = rozmiesc(p, k, waski, null);
  const E = naEkran(p, k);
  const takzeWBok = p.praca === 'tarcza' && p.obciazenia.some((o) => jestPozioma(p, o.id));

  const wyniki = p.praca === 'tarcza'
    ? podpory.map((v) => poleReakcji(v, waski, takzeWBok))
    : silaWNarozuOpisana(k, waski) ? p.obrys.map((q) => poleTekstu(podpisSilyWNarozu(p, k, E(q, p.grubosc / 2000), q, NAJDLUZSZA_SILA_W_NAROZU))) : [];

  return [...podpisy.map(poleTekstu), ...wyniki];
}

// ---------------------------------------------------------------- podpory

const skalaZnaku = (waski: boolean): number => (waski ? 1.15 : 1.35);

function podpora(p: Powierzchnia, k: Kamera, E: NaEkran, v: Podpora, waski: boolean): RysunekPodpory[] {
  if (!('krawedz' in v)) {
    if (v.rodzaj === 'linia') { const q = [E(v.a), E(v.b)]; return [{ id: v.id, kreski: M(wymagane(q[0], 'wartość')) + L(wymagane(q[1], 'wartość')), cienkie: '', znak: null, podpis: wymagane(q[1], 'wartość'), pole: wokol(q, 8) }]; }
    // Słup pod płytą: jego przekrój z przekątnymi, tak jak na rzucie stropu.
    const [a, b] = ['a' in v ? v.a / 2000 : 0.2, 'b' in v ? v.b / 2000 : 0.2];
    const [x, y] = [v.x, v.y];
    const q = [E({ x: x - a, y: y - b }), E({ x: x + a, y: y - b }), E({ x: x + a, y: y + b }), E({ x: x - a, y: y + b })] as const;
    return [{ id: v.id, kreski: `${M(q[0])}${L(q[1])}${L(q[2])}${L(q[3])}Z`, cienkie: M(q[0]) + L(q[2]) + M(q[1]) + L(q[3]), znak: null, podpis: [Math.max(...q.map((r) => r[0])) + 8, q[0][1] + 4], pole: wokol(q, 8) }];
  }
  const kr = krawedz(p, v.krawedz);
  if (!kr || kr.kolo) return [];
  const [od, dokad] = zakresNaKrawedzi(v, kr.dlugosc);
  const [A, B, S] = [naKrawedzi(kr, od), naKrawedzi(kr, dokad), naKrawedzi(kr, (od + dokad) / 2)];
  const z = naZewnatrz(p, kr);
  const [a, b, s] = [E(A), E(B), E(S)];
  // Kierunek na zewnątrz na ekranie, px na metr.
  const [zx, zy] = [E({ x: S.x + z.x, y: S.y + z.y })[0] - s[0], E({ x: S.x + z.x, y: S.y + z.y })[1] - s[1]];
  const zl = Math.hypot(zx, zy) || 1;
  if (p.praca === 'plyta' || v.rodzaj === 'krawedz') {
    // Podparcie na całej długości: na rzucie kreska przerywana znaczy, że płyta leży, a zakreskowana, że jest zamocowana.
    const utwierdzona = p.praca === 'tarcza' || ('obrot' in v && v.obrot !== 'wolny');
    const odsun = (q: Px, o: number): Px => [q[0] + (zx / zl) * o, q[1] + (zy / zl) * o];
    const [a1, b1] = [odsun(a, 4), odsun(b, 4)];
    const dl = Math.hypot(b1[0] - a1[0], b1[1] - a1[1]);
    const [ux, uy] = [(b1[0] - a1[0]) / (dl || 1), (b1[1] - a1[1]) / (dl || 1)];
    let cienkie = '';
    if (utwierdzona) for (let t = 6; t <= dl; t += 9) { const q: Px = [a1[0] + ux * t, a1[1] + uy * t]; cienkie += M(q) + L([q[0] + (zx / zl) * 8 - ux * 6, q[1] + (zy / zl) * 8 - uy * 6]); }
    else for (let t = 0; t < dl - 3; t += 14) { const [c, d] = [Math.min(t, dl), Math.min(t + 8, dl)]; cienkie += M(odsun([a[0] + ux * c, a[1] + uy * c], 6)) + L(odsun([a[0] + ux * d, a[1] + uy * d], 6)); }
    return [{ id: v.id, kreski: utwierdzona ? M(a1) + L(b1) : '', cienkie, znak: null, podpis: odsun(s, 26), pole: wokol([a1, b1, odsun(a, 14), odsun(b, 14)], 4) }];
  }
  const slup = v;
  // Znak stoi pod krawędzią, więc na boku ściany obraca się razem z nią. Więzi są w osiach ściany, a nie krawędzi.
  const poziomo = Math.abs(z.x) > Math.abs(z.y);
  const znak = znakPodpory({ wiezy: { pion: poziomo ? slup.x : slup.y, wzdluz: poziomo ? slup.y : slup.x, obrot: 'wolny' } }, { x: 0, yGora: 0, yDol: 0, strona: 0 });
  const { prawo, gora } = osieKamery(k);
  const f = (q: number) => Math.round(q * 1e4) / 1e4;
  const plaszczyzna = zUkosa(k) ? `matrix(${f(prawo.x)} ${f(-gora.x)} ${f(-prawo.y)} ${f(gora.y)} ${f(s[0])} ${f(s[1])})` : `translate(${f(s[0])} ${f(s[1])})`;
  const kat = (Math.atan2(-z.y, z.x) * 180) / Math.PI - 90;
  const wielkosc = 24 * skalaZnaku(waski);
  const koniec: Px = [s[0] + (zx / zl) * wielkosc, s[1] + (zy / zl) * wielkosc];
  return [{
    id: v.id, kreski: M(a) + L(b), cienkie: '', znak: { transform: `${plaszczyzna} rotate(${f(kat)}) scale(${skalaZnaku(waski)})`, znak },
    podpis: [s[0] + (zx / zl) * (wielkosc + 16), s[1] + (zy / zl) * (wielkosc + 16)], pole: wokol([a, b, koniec, [koniec[0] - 14, koniec[1]], [koniec[0] + 14, koniec[1]]], 4),
  }];
}

// ---------------------------------------------------------------- obciążenia

const DLUGOSC_SILY = 46;
const PASMO = 26;
/** Obciążenie płyty rysuje się nad nią na takiej wysokości, m. */
const NAD_PLYTA = 0.45;

function obciazenia(p: Powierzchnia, k: Kamera, E: NaEkran, wysokosc: (q: Punkt) => number): { rysunki: RysunekObciazenia[]; podpisy: Podpis[] } {
  const podpisy: Podpis[] = [];
  const rzedy = new Map<string, number>();
  const opis = (o: Obciazenie, x: number, y: number, kotwica: Kotwica, v: number, jednostka: string) => podpisy.push(podpis(o.id, x, y, `${bezZer(v)}\u202f${jednostka}`, kotwica, { co: 'wartosc', id: o.id }));
  const rysunki = obciazeniaZ(p).flatMap((o): RysunekObciazenia[] => {
    if ('krawedz' in o) return naKrawedziSciany(p, k, E, o, rzedy, opis);
    const h = p.grubosc / 2000;
    if (o.rodzaj === 'sila' && 'x' in o) {
      const q = { x: o.x, y: o.y };
      const stopa = E(q, h + wysokosc(q));
      const pion = rzutKierunku(k, wSwiat('plyta', { x: 0, y: 0 }, 1));
      const slad = 'slad' in o ? o.slad : undefined;
      const obrys = slad ? ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => { const r = { x: q.x + (a * slad.a) / 2000, y: q.y + (b * slad.b) / 2000 }; return E(r, h + wysokosc(r)); }) : null;
      const pasmo = obrys ? `${M(wymagane(obrys[0], 'naroże'))}${obrys.slice(1).map(L).join('')}Z` : '';
      if (-pion[1] < 0.3 * k.s) {
        // Z góry strzałka idzie prosto w rysunek: kółko z krzyżykiem, jak lotki strzały.
        const [r, d] = [8, 5.6];
        opis(o, stopa[0] + 14, stopa[1] - 8, 'start', o.P, 'kN');
        return [{ id: o.id, pasmo, cienkie: `${M([stopa[0] - d, stopa[1] - d])}${L([stopa[0] + d, stopa[1] + d])}${M([stopa[0] - d, stopa[1] + d])}${L([stopa[0] + d, stopa[1] - d])}`, grube: `M${n(stopa[0] - r)} ${n(stopa[1])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`, groty: '', pole: wokol([stopa], 14) }];
      }
      const ogon: Px = [stopa[0], stopa[1] - DLUGOSC_SILY - 14];
      opis(o, ogon[0], ogon[1] - 7, 'middle', o.P, 'kN');
      return [{ id: o.id, pasmo, cienkie: '', grube: M(ogon) + L([stopa[0], stopa[1] - 9]), groty: grot(stopa[0], stopa[1] - 1, 0, 1, 12), pole: wokol([ogon, stopa], 10) }];
    }
    if (o.rodzaj === 'liniowe' && 'a' in o) {
      const [a, b] = [E(o.a, h + wysokosc(o.a)), E(o.b, h + wysokosc(o.b))];
      opis(o, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 12, 'middle', o.q, 'kN/m');
      return [{ id: o.id, pasmo: '', cienkie: '', grube: M(a) + L(b), groty: '', pole: wokol([a, b], 8) }];
    }
    const obrys = o.obszar ?? p.obrys;
    const dol = obrys.map((q) => E(q, h));
    const gora = obrys.map((q) => E(q, h + NAD_PLYTA));
    const zGory = Math.hypot(wymagane(gora[0], 'góra')[0] - wymagane(dol[0], 'dół')[0], wymagane(gora[0], 'góra')[1] - wymagane(dol[0], 'dół')[1]) < 12;
    const srodekGory = gora.reduce((naj, q) => (q[1] < naj[1] ? q : naj));
    if (zGory) {
      const s = o.obszar ? wokol(dol, 0) : null;
      const naj = wokol(dol, 0);
      opis(o, s ? (s.x0 + s.x1) / 2 : (naj.x0 + naj.x1) / 2, s ? (s.y0 + s.y1) / 2 : naj.y0 - 18, 'middle', o.q, 'kN/m²');
      return [{ id: o.id, pasmo: o.obszar ? `${M(wymagane(dol[0], 'dół'))}${dol.slice(1).map(L).join('')}Z` : '', cienkie: o.obszar ? `${M(wymagane(dol[0], 'dół'))}${dol.slice(1).map(L).join('')}Z` : '', grube: '', groty: '', pole: s ? wokol(dol, 0) : { x0: 0, x1: 0, y0: 0, y1: 0 } }];
    }
    // Strzałki stoją tylko wzdłuż dalszych brzegów, więc nie zasłaniają tego, co dzieje się z płytą.
    let [cienkie, groty] = ['', ''];
    let najdluzszy = { l: 0, x: srodekGory[0], y: srodekGory[1] };
    const srodek = wokol(dol, 0);
    obrys.forEach((a, i) => {
      const b = wymagane(obrys[(i + 1) % obrys.length], 'naroże');
      const [A, B] = [E(a, h + NAD_PLYTA), E(b, h + NAD_PLYTA)];
      if ((E(a, h)[1] + E(b, h)[1]) / 2 > (srodek.y0 + srodek.y1) / 2) return;
      cienkie += M(A) + L(B);
      const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (l > najdluzszy.l) najdluzszy = { l, x: (A[0] + B[0]) / 2, y: (A[1] + B[1]) / 2 };
      const ile = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 1));
      for (let j = 0; j < ile; j++) {
        const q = { x: a.x + ((b.x - a.x) * (j + 0.5)) / ile, y: a.y + ((b.y - a.y) * (j + 0.5)) / ile };
        const [u, w] = [E(q, h + NAD_PLYTA), E(q, h)];
        cienkie += M(u) + L([w[0], w[1] - 5]);
        groty += grot(w[0], w[1], 0, 1, 7);
      }
    });
    opis(o, najdluzszy.x, najdluzszy.y - 12, 'middle', o.q, 'kN/m²');
    return [{ id: o.id, pasmo: '', cienkie, grube: '', groty, pole: wokol([srodekGory], 6) }];
  });
  return { rysunki, podpisy };
}

const odcinekWolny = (poczatek: number, koniec: number): [number, number] => [poczatek, koniec];

function naKrawedziSciany(p: Powierzchnia, k: Kamera, E: NaEkran, o: Extract<Obciazenie, { krawedz: string }>, rzedy: Map<string, number>, opis: (o: Obciazenie, x: number, y: number, kotwica: Kotwica, v: number, jednostka: string) => void): RysunekObciazenia[] {
  const kr: Krawedz | undefined = krawedz(p, o.krawedz);
  if (!kr || kr.kolo) return [];
  const z = naZewnatrz(p, kr);
  const wartosc = o.rodzaj === 'sila' ? o.P : o.q;
  const znak = Math.sign(wartosc || 1);
  const d = wPare(kierunek(o.pochylenie), (v) => v * znak);
  const e0 = rzutKierunku(k, { x: d[0], y: d[1], z: 0 });
  const dl = Math.hypot(...e0) || 1;
  const e: Px = [e0[0] / dl, e0[1] / dl];
  // Siła, która odciąga od betonu, zaczyna się na krawędzi: tak wygląda strop podwieszony do ściany.
  const ciagnie = d[0] * z.x + d[1] * z.y > 0.2;
  const klucz = `${kr.id}:${ciagnie}`;
  const rzad = rzedy.get(klucz) ?? 0;
  rzedy.set(klucz, rzad + 1);
  const [od, dokad] = zakresNaKrawedzi(o, kr.dlugosc);
  const kotwica = (q: Px, zwrot: 1 | -1): [number, number, Kotwica] => (Math.abs(e[0]) > Math.abs(e[1]) ? [q[0] + zwrot * Math.sign(e[0]) * 8, q[1] + 4, zwrot * e[0] > 0 ? 'start' : 'end'] : [q[0], q[1] + (zwrot * e[1] > 0 ? 18 : -8), 'middle']);
  if (o.rodzaj === 'sila') {
    const s = E(naKrawedzi(kr, (od + dokad) / 2));
    const [a, b] = [E(naKrawedzi(kr, od)), E(naKrawedzi(kr, dokad))];
    const poczatek: Px = ciagnie ? [s[0] + e[0] * 4, s[1] + e[1] * 4] : [s[0] - e[0] * (DLUGOSC_SILY + 6), s[1] - e[1] * (DLUGOSC_SILY + 6)];
    const koniec: Px = ciagnie ? [s[0] + e[0] * (DLUGOSC_SILY + 4), s[1] + e[1] * (DLUGOSC_SILY + 4)] : [s[0] - e[0] * 2, s[1] - e[1] * 2];
    const [x, y, kot] = kotwica(ciagnie ? koniec : poczatek, ciagnie ? 1 : -1);
    opis(o, x, y, kot, Math.abs(wartosc), 'kN');
    // Podkładka, na której stoi siła, ma na krawędzi swoją prawdziwą szerokość.
    return [{ id: o.id, pasmo: '', cienkie: '', grube: M(poczatek) + L([koniec[0] - e[0] * 8, koniec[1] - e[1] * 8]) + M(a) + L(b), groty: grot(koniec[0], koniec[1], e[0], e[1], 12), pole: wokol([poczatek, koniec], 10) }];
  }
  const q2 = o.q2 ?? o.q;
  const najwieksza = Math.max(Math.abs(o.q), Math.abs(q2), 1e-9);
  // Podpory stoją na tej samej krawędzi co podwieszone obciążenie, więc strzałki robią im miejsce.
  const zajete = ciagnie ? podporyZ(p).flatMap((v) => ('krawedz' in v && v.krawedz === kr.id && v.rodzaj === 'slup' ? [zakresNaKrawedzi(v, kr.dlugosc)] : [])) : [];
  const zapas = 14 / k.s;
  const wolne = zajete.sort((a, b) => a[0] - b[0]).reduce<[number, number][]>((c, [a, b]) => c.flatMap(([x, y]): [number, number][] => (b + zapas <= x || a - zapas >= y ? [[x, y]] : [...(a - zapas > x + 0.05 ? [odcinekWolny(x, a - zapas)] : []), ...(b + zapas < y - 0.05 ? [odcinekWolny(b + zapas, y)] : [])])), [[od, dokad]]);
  const odsun = 2 + rzad * (PASMO + 6);
  const wysokosc = (s: number) => (PASMO * Math.abs(o.q + ((q2 - o.q) * (s - od)) / Math.max(dokad - od, 1e-9))) / najwieksza;
  const strona = ciagnie ? 1 : -1;
  const przy = (s: number, h: number): Px => { const q = E(naKrawedzi(kr, s)); return [q[0] + strona * e[0] * (odsun + h), q[1] + strona * e[1] * (odsun + h)]; };
  let [pasmo, cienkie, groty] = ['', '', ''];
  for (const [a, b] of wolne) {
    pasmo += `${M(przy(a, 0))}${L(przy(a, wysokosc(a)))}${L(przy(b, wysokosc(b)))}${L(przy(b, 0))}Z`;
    cienkie += M(przy(a, ciagnie ? 0 : wysokosc(a))) + L(przy(b, ciagnie ? 0 : wysokosc(b)));
    const ile = Math.max(Math.round(((b - a) * k.s) / 24), 1);
    for (let j = 0; j <= ile; j++) {
      const s = a + ((b - a) * j) / ile;
      const h = wysokosc(s);
      if (h < 8) continue;
      const [start, koniec] = ciagnie ? [przy(s, 0), przy(s, h)] : [przy(s, h), przy(s, 0)];
      cienkie += M(start) + L([koniec[0] - e[0] * 5, koniec[1] - e[1] * 5]);
      groty += grot(koniec[0], koniec[1], e[0], e[1], 7);
    }
  }
  const srodek = wolne.reduce((naj, w) => (w[1] - w[0] > naj[1] - naj[0] ? w : naj), wolne[0] ?? [od, dokad]);
  const [x, y, kot] = kotwica(przy((srodek[0] + srodek[1]) / 2, PASMO), strona);
  opis(o, x, y, kot, Math.abs(o.q), 'kN/m');
  return [{ id: o.id, pasmo, cienkie, grube: '', groty, pole: wokol([przy(od, 0), przy(dokad, 0), przy(od, PASMO), przy(dokad, PASMO)], 2) }];
}

// ---------------------------------------------------------------- wymiary

/** Wymiary całości: pod rysunkiem i z lewej, tak jak na kartce. */
function wymiary(p: Powierzchnia, k: Kamera, E: NaEkran, waski: boolean, zajete: readonly Podpis[]): { linie: Odcinek[]; kreski: Odcinek[]; podpisy: Podpis[] } {
  const wynik: { linie: Odcinek[]; kreski: Odcinek[]; podpisy: Podpis[] } = { linie: [], kreski: [], podpisy: [] };
  const c = obszar(p.obrys);
  const ukosem = zUkosa(k);
  const rogi = wokol(p.obrys.map((q) => E(q)), 0);
  for (const os of ['x', 'y'] as const) {
    const l = linie(p, os);
    const kierunekOsi = rzutKierunku(k, wSwiat(p.praca, os === 'x' ? { x: 1, y: 0 } : { x: 0, y: 1 }));
    if (l.length < 2 || Math.hypot(...kierunekOsi) < 0.12 * k.s) continue;
    let punkt: (v: number) => Px;
    const pionowa = Math.abs(kierunekOsi[0]) < 0.35 * Math.abs(kierunekOsi[1]);
    if (ukosem) {
      // Z ukosa wymiar leży w płaszczyźnie rysunku, obok krawędzi najbliższej patrzącemu.
      const poza = 0.5;
      const bliski = E({ x: c.x0, y: c.y0 })[1] > E({ x: c.x0, y: c.y1 })[1] ? c.y0 - poza : c.y1 + poza;
      const prawy = E({ x: c.x1, y: c.y0 })[1] > E({ x: c.x0, y: c.y0 })[1] ? c.x1 + poza : c.x0 - poza;
      punkt = (v) => E(os === 'x' ? { x: v, y: bliski } : { x: prawy, y: v });
    } else if (os === 'x') {
      const pod = p.praca === 'tarcza' ? (waski ? 74 : 98) : waski ? 30 : 46;
      punkt = (v) => [E({ x: v, y: c.y0 })[0], rogi.y1 + pod];
    } else {
      const lewo = Math.min(rogi.x0 - (waski ? 14 : 40), ...zajete.filter((q) => q.pole.y1 > rogi.y0 && q.pole.x1 < rogi.x0 + 20).map((q) => q.pole.x0 - 12));
      punkt = (v) => [lewo, E({ x: c.x0, y: v })[1]];
    }
    const px = l.map(punkt);
    wynik.linie.push([...wymagane(px[0], 'punkt na ekranie'), ...wymagane(px.at(-1), 'punkt na ekranie')]);
    for (const [x, y] of px) wynik.kreski.push([x - 4, y + 4, x + 4, y - 4]);
    for (let i = 0; i + 1 < l.length; i++) {
      const [a, b] = [wymagane(px[i], 'punkt na ekranie'), wymagane(px[i + 1], 'punkt na ekranie')];
      const wartosc = wymagane(l[i + 1], 'wartość') - wymagane(l[i], 'wartość');
      const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const tekst = bezZer(wartosc);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < (pionowa ? 14 : szerokoscTekstu(tekst, PISMO) + 4)) continue;
      wynik.podpisy.push(podpis(`${os}${i}`, pionowa ? x - 8 : ukosem ? x + 6 : x, pionowa ? y + 4 : y + 18, tekst, pionowa ? 'end' : ukosem ? 'start' : 'middle', { co: 'wymiar', os, odcinek: i, wartosc }));
    }
  }
  return wynik;
}

/** Od otworu do najbliższego brzegu betonu w czterech kierunkach, i jego własne wymiary. */
function wymiaryOtworu(p: Powierzchnia, E: NaEkran, o: Otwor): { linie: Odcinek[]; kreski: Odcinek[]; podpisy: Podpis[] } {
  const w = obszarOtworu(o);
  const [sx, sy] = [(w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2];
  const inne = krawedzieKsztaltu({ obrys: p.obrys, otwory: p.otwory.filter((v) => v !== o) });
  /** Najbliższa krawędź na poziomej albo pionowej kresce w tę stronę. */
  const doBrzegu = (os: 'x' | 'y', skad: number, strona: 1 | -1): number => {
    const [druga, stala] = os === 'x' ? (['y', sy] as const) : (['x', sx] as const);
    let naj = Infinity;
    for (const k of inne) {
      if (k.kolo) {
        const c = k.kolo.r ** 2 - (stala - k.kolo[druga]) ** 2;
        if (c > 0) for (const z of [-1, 1]) { const v = strona * (k.kolo[os] + z * Math.sqrt(c) - skad); if (v > 0) naj = Math.min(naj, v); }
      } else if (k.a[druga] > stala !== k.b[druga] > stala) {
        const v = strona * (k.a[os] + ((stala - k.a[druga]) / (k.b[druga] - k.a[druga])) * (k.b[os] - k.a[os]) - skad);
        if (v > 0) naj = Math.min(naj, v);
      }
    }
    return naj;
  };
  const wynik: { linie: Odcinek[]; kreski: Odcinek[]; podpisy: Podpis[] } = { linie: [], kreski: [], podpisy: [] };
  const wymiar = (a: Punkt, b: Punkt, pole: Extract<CelPodpisu, { co: 'otwor' }>['pole'], wartosc: number, wSrodku: boolean) => {
    if (!Number.isFinite(wartosc) || wartosc < 1e-3) return;
    const [A, B] = [E(a), E(b)];
    if (!wSrodku) { wynik.linie.push([...A, ...B]); for (const [x, y] of [A, B]) wynik.kreski.push([x - 4, y + 4, x + 4, y - 4]); }
    const [x, y] = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    const pionowa = Math.abs(A[1] - B[1]) > Math.abs(A[0] - B[0]);
    wynik.podpisy.push(podpis(`${o.id}:${pole}`, pionowa ? x + 8 : x, pionowa ? y + 4 : y - 7, bezZer(wartosc), pionowa ? 'start' : 'middle', { co: 'otwor', id: o.id, pole, wartosc }));
  };
  const [lewo, prawo, dol, gora] = [doBrzegu('x', w.x0, -1), doBrzegu('x', w.x1, 1), doBrzegu('y', w.y0, -1), doBrzegu('y', w.y1, 1)];
  wymiar({ x: w.x0 - lewo, y: sy }, { x: w.x0, y: sy }, 'x', lewo, false);
  wymiar({ x: w.x1, y: sy }, { x: w.x1 + prawo, y: sy }, 'doPrawej', prawo, false);
  wymiar({ x: sx, y: w.y0 - dol }, { x: sx, y: w.y0 }, 'y', dol, false);
  wymiar({ x: sx, y: w.y1 }, { x: sx, y: w.y1 + gora }, 'doGory', gora, false);
  if (o.ksztalt === 'wielokat') {
    wymiar({ x: w.x0, y: w.y0 }, { x: w.x1, y: w.y0 }, 'b', w.x1 - w.x0, true);
    wymiar({ x: w.x0, y: w.y0 }, { x: w.x0, y: w.y1 }, 'h', w.y1 - w.y0, true);
  }
  return wynik;
}

// ---------------------------------------------------------------- trafianie

export const wPolu = ({ x0, y0, x1, y1 }: Pole, [x, y]: Px, luz = 0): boolean => x >= x0 - luz && x <= x1 + luz && y >= y0 - luz && y <= y1 + luz;

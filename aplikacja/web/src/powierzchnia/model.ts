/** Zmiany ściany i płyty jako czyste funkcje. Każda oddaje dokument, który dalej ma sens: podpora nie wystaje poza krawędź, a otwór zostaje w betonie. */
import {
  bladKsztaltu, krawedzieKsztaltu, NAJKROTSZA_KRAWEDZ, naKrawedzi, podporyNaLukach, podwojnePole, trzymaSrednio, wBetonie, wewnatrz, type Kratownica, type Krawedz, type Naroze, type ObciazeniePlyty, type ObciazenieTarczy, type Otwor, type Plyta, type PodporaPlyty, type PodporaTarczy,
  type Powierzchnia, type Punkt, type Tarcza,
} from '@strzemie/powierzchnie';
import { TABELA_ODDZIALYWAN, type IdOddzialywania } from '@strzemie/silnik';

export type Podpora = PodporaTarczy | PodporaPlyty;
export type Obciazenie = ObciazenieTarczy | ObciazeniePlyty;

/** Wymiary co centymetr: gładko pod palcem, a na rysunku bez ogonków. */
export const doCm = (v: number): number => Math.round(v * 100) / 100 + 0;
export const odleglosc = (a: Punkt, b: Punkt): number => Math.hypot(b.x - a.x, b.y - a.y);

export interface Obszar { x0: number; x1: number; y0: number; y1: number }
export const obszar = (n: readonly Punkt[]): Obszar => ({ x0: Math.min(...n.map((q) => q.x)), x1: Math.max(...n.map((q) => q.x)), y0: Math.min(...n.map((q) => q.y)), y1: Math.max(...n.map((q) => q.y)) });
export const obszarOtworu = (o: Otwor): Obszar => (o.ksztalt === 'kolo' ? { x0: o.x - o.r, x1: o.x + o.r, y0: o.y - o.r, y1: o.y + o.r } : obszar(o.naroza));
/** Większy wymiar, m. */
export const wymiar = ({ obrys }: Pick<Powierzchnia, 'obrys'>): number => { const o = obszar(obrys); return Math.max(o.x1 - o.x0, o.y1 - o.y0); };

/** Pierwsza wolna nazwa: O1, O2 i tak dalej. */
export function nowyId(p: Powierzchnia, poczatek: string): string {
  const zajete = new Set([...p.obrys, ...p.otwory, ...p.podpory, ...p.obciazenia, ...p.przypadki].map((v) => v.id));
  for (let i = 1; ; i++) if (!zajete.has(`${poczatek}${i}`)) return `${poczatek}${i}`;
}

/** Nazwy naroży obrysu to kolejne litery, ale tylko te, których nie ma jeszcze nic innego w dokumencie. */
function wolneLitery(p: Powierzchnia, ile: number): string[] {
  const zajete = new Set([...p.obrys, ...p.otwory, ...p.podpory, ...p.obciazenia, ...p.przypadki, ...(p.kombinacje ?? [])].map((v) => v.id));
  const wynik: string[] = [];
  for (let i = 0; wynik.length < ile; i++) { const id = String.fromCharCode(65 + (i % 26)) + (i < 26 ? '' : Math.floor(i / 26)); if (!zajete.has(id)) wynik.push(id); }
  return wynik;
}

// ---------------------------------------------------------------- krawędzie

/** Po zmianie kształtu to, co stoi na krawędzi, mieści się na niej, a bez krawędzi znika razem z nią. */
export function uporzadkuj<P extends Powierzchnia>(p: P): P {
  const dlugosci = new Map(krawedzieKsztaltu(p).map((k) => [k.id, k.dlugosc]));
  const popraw = <T extends object>(v: T): T[] => {
    if (!('krawedz' in v)) return [v];
    const l = dlugosci.get(v.krawedz as string);
    if (l === undefined) return [];
    if ('s' in v) { const s = Math.min(Math.max(v.s as number, 0), l); return [s === v.s ? v : { ...v, s }]; }
    const { od, do: dokad } = v as { od?: number; do?: number };
    if (od === undefined && dokad === undefined) return [v];
    const [a, b] = [Math.min(od ?? 0, l - 0.05), Math.min(dokad ?? l, l)];
    return [a === od && b === dokad ? v : { ...v, od: Math.max(a, 0), do: b }];
  };
  const [podpory, obciazenia] = [(p.podpory as Podpora[]).flatMap(popraw), (p.obciazenia as Obciazenie[]).flatMap(popraw)];
  return { ...p, podpory, obciazenia } as P;
}

/** Najbliższa krawędź i miejsce na niej, m od jej początku. Koła nie bierze, bo na nim nic nie stoi. */
export function najblizszaKrawedz(p: Pick<Powierzchnia, 'obrys' | 'otwory'>, q: Punkt, tylko: (k: Krawedz) => boolean = () => true, dalej: (k: Krawedz) => number = () => 0): { k: Krawedz; s: number; d: number } | null {
  let naj: { k: Krawedz; s: number; d: number } | null = null;
  for (const k of krawedzieKsztaltu(p)) {
    if (k.kolo || !tylko(k)) continue;
    const s = Math.min(Math.max(((q.x - k.a.x) * (k.b.x - k.a.x) + (q.y - k.a.y) * (k.b.y - k.a.y)) / k.dlugosc, 0), k.dlugosc);
    const d = odleglosc(q, naKrawedzi(k, s)) + dalej(k);
    if (!naj || d < naj.d - 1e-9) naj = { k, s, d };
  }
  return naj;
}
/** Przy rogu ściany słup woli stanąć pod spodem, a obciążenie na wierzchu, nawet gdy ręka trafiła bliżej boku. */
const W_ROGU = 0.3;
const woli = (p: Powierzchnia, strona: 1 | -1) => (k: Krawedz): number => (p.praca === 'tarcza' && strona * naZewnatrz(p, k).y < 0.5 ? W_ROGU : 0);
export const krawedz = (p: Powierzchnia, id: string): Krawedz | undefined => krawedzieKsztaltu(p).find((k) => k.id === id);

/** Kierunek od betonu na zewnątrz, także w głąb otworu. */
export function naZewnatrz(p: Pick<Powierzchnia, 'obrys' | 'otwory'>, k: Krawedz): Punkt {
  const petla = p.obrys.some((v) => v.id === k.id) ? p.obrys : (p.otwory.find((o) => o.ksztalt === 'wielokat' && o.naroza.some((v) => v.id === k.id)) as Extract<Otwor, { ksztalt: 'wielokat' }>).naroza;
  const z = Math.sign(podwojnePole(petla)) * (petla === p.obrys ? 1 : -1);
  return { x: (z * (k.b.y - k.a.y)) / k.dlugosc, y: (-z * (k.b.x - k.a.x)) / k.dlugosc };
}

// ---------------------------------------------------------------- kształt

/** Boki pionowe i poziome takie zostają, więc prostokąt ciągnięty za róg jest nadal prostokątem. */
function przesunRog(n: readonly Naroze[], id: string, dokad: Punkt): Naroze[] {
  const i = n.findIndex((v) => v.id === id);
  const [a, stary, b] = [n.at(i - 1)!, n[i]!, n[(i + 1) % n.length]!];
  const razem = (v: Naroze): Naroze => ({ ...v, ...(Math.abs(v.x - stary.x) < 1e-6 && { x: dokad.x }), ...(Math.abs(v.y - stary.y) < 1e-6 && { y: dokad.y }) });
  return n.map((v) => (v === stary ? { ...v, x: dokad.x, y: dokad.y } : v === a || v === b ? razem(v) : v));
}

/** Kształt nie da się wyciąć, więc zostaje poprzedni. Przy ciągnięciu znaczy to: ręka idzie dalej, a otwór opiera się o krawędź. */
const jesliDobry = <P extends Powierzchnia>(stary: P, nowy: P): P => (bladKsztaltu(nowy) ? stary : uporzadkuj(nowy));

export function przesunNaroze<P extends Powierzchnia>(p: P, id: string, dokad: Punkt): P {
  if (p.obrys.some((v) => v.id === id)) return jesliDobry(p, { ...p, obrys: przesunRog(p.obrys, id, dokad) });
  return jesliDobry(p, { ...p, otwory: p.otwory.map((o) => (o.ksztalt === 'wielokat' && o.naroza.some((v) => v.id === id) ? { ...o, naroza: przesunRog(o.naroza, id, dokad) } : o)) });
}

const przesuniety = (o: Otwor, dx: number, dy: number): Otwor => (o.ksztalt === 'kolo' ? { ...o, x: doCm(o.x + dx), y: doCm(o.y + dy) } : { ...o, naroza: o.naroza.map((v) => ({ ...v, x: doCm(v.x + dx), y: doCm(v.y + dy) })) });
const zOtworem = <P extends Powierzchnia>(p: P, o: Otwor): P => ({ ...p, otwory: p.otwory.map((v) => (v.id === o.id ? o : v)) });

/** Między oknem a krawędzią musi zostać tyle betonu, m. Tyle zajmują dwa pręty z otuliną. */
export const NAJWEZEJ = 0.1;
const zaBlisko = (p: Powierzchnia, o: Otwor): boolean => {
  // Otwór powiększony o najwęższy pas mieści się w kształcie wtedy, gdy ten pas naprawdę zostaje.
  const { x0, x1, y0, y1 } = obszarOtworu(o);
  const m = NAJWEZEJ - NAJKROTSZA_KRAWEDZ;
  const wiekszy: Otwor = o.ksztalt === 'kolo' ? { ...o, r: o.r + m } : { ...o, naroza: o.naroza.map((v) => ({ ...v, x: v.x + (v.x > (x0 + x1) / 2 ? m : -m), y: v.y + (v.y > (y0 + y1) / 2 ? m : -m) })) };
  return bladKsztaltu(zOtworem(p, wiekszy)) !== null;
};

/** Otwór idzie za ręką, a gdy trafia na krawędź albo na inny otwór, ślizga się po niej. @param stary otwór w miejscu, w którym go złapano */
export function przesunOtwor<P extends Powierzchnia>(p: P, stary: Otwor, dx: number, dy: number): P {
  const teraz = p.otwory.find((o) => o.id === stary.id);
  if (!teraz) return p;
  const cel = przesuniety(stary, dx, dy);
  if (!zaBlisko(p, cel)) return uporzadkuj(zOtworem(p, cel));
  const [a, b] = [obszarOtworu(teraz), obszarOtworu(cel)];
  const [mx, my] = [b.x0 - a.x0, b.y0 - a.y0];
  let wynik = teraz;
  // Każda oś osobno i połowieniem, więc otwór dochodzi do samej krawędzi, a nie staje przed nią.
  for (const [ox, oy] of [[mx, 0], [0, my]] as const) {
    let [dobre, zle] = [0, 1];
    if (!zaBlisko(p, przesuniety(wynik, ox, oy))) dobre = 1;
    else for (let i = 0; i < 9; i++) { const t = (dobre + zle) / 2; if (zaBlisko(p, przesuniety(wynik, ox * t, oy * t))) zle = t; else dobre = t; }
    if (dobre > 0 && !zaBlisko(p, przesuniety(wynik, ox * dobre, oy * dobre))) wynik = przesuniety(wynik, ox * dobre, oy * dobre);
  }
  return uporzadkuj(zOtworem(p, wynik));
}

export const zmienPromien = <P extends Powierzchnia>(p: P, id: string, r: number): P => { const o = p.otwory.find((v) => v.id === id); return o?.ksztalt === 'kolo' ? jesliDobry(p, zOtworem(p, { ...o, r: Math.max(doCm(r), 0.05) })) : p; };

/** Boki prostokątnego otworu i jego odległości od lewej i od dołu całości. */
export function ustawOtwor<P extends Powierzchnia>(p: P, id: string, z: Partial<{ x: number; y: number; b: number; h: number }>): P {
  const o = p.otwory.find((v) => v.id === id);
  if (!o) return p;
  const [t, c] = [obszarOtworu(o), obszar(p.obrys)];
  const [x0, y0, b, h] = [z.x === undefined ? t.x0 : c.x0 + z.x, z.y === undefined ? t.y0 : c.y0 + z.y, z.b ?? t.x1 - t.x0, z.h ?? t.y1 - t.y0];
  if (o.ksztalt === 'kolo') return jesliDobry(p, zOtworem(p, { ...o, x: x0 + o.r, y: y0 + o.r }));
  const w = (v: number, od: number, dokad: number, nowy: number, dl: number) => doCm(nowy + ((v - od) / Math.max(dokad - od, 1e-9)) * dl);
  return jesliDobry(p, zOtworem(p, { ...o, naroza: o.naroza.map((v) => ({ ...v, x: w(v.x, t.x0, t.x1, x0, b), y: w(v.y, t.y0, t.y1, y0, h) })) }));
}

/** Zmiana wymiaru rozsuwa wszystko, co leży dalej, tak jak w konstrukcji z prętów. */
export function rozsun<P extends Powierzchnia>(p: P, os: 'x' | 'y', odcinek: number, dlugosc: number): P {
  const l = linie(p, os);
  const [a, b] = [l[odcinek]!, l[odcinek + 1]!];
  const o = dlugosc - (b - a);
  const dalej = <T extends Punkt>(v: T): T => (v[os] > a + 1e-6 ? { ...v, [os]: doCm(v[os] + o) } : v);
  const nowy = { ...p, obrys: p.obrys.map(dalej) } as P;
  // Okna za rozsuwanym miejscem jadą razem z resztą ściany, a w środku odcinka zostają tam, gdzie są.
  nowy.otwory = p.otwory.map((v) => { const q = obszarOtworu(v); return (os === 'x' ? q.x0 : q.y0) >= b - 1e-6 ? przesuniety(v, os === 'x' ? o : 0, os === 'y' ? o : 0) : v; });
  if (nowy.praca === 'plyta') nowy.podpory = nowy.podpory.map((v) => (v.rodzaj === 'slup' ? dalej(v) : v.rodzaj === 'linia' ? { ...v, a: dalej(v.a), b: dalej(v.b) } : v));
  return jesliDobry(p, nowy);
}
/** Linie, od których mierzy się wymiary: różne położenia naroży obrysu. */
export const linie = ({ obrys }: Pick<Powierzchnia, 'obrys'>, os: 'x' | 'y'): number[] => [...new Set(obrys.map((v) => Math.round(v[os] * 1000) / 1000))].sort((a, b) => a - b);

/** Dwa rogi to prostokąt, a więcej punktów to obrys narożnik po narożniku. Zawsze w tę samą stronę. */
export function rogi(punkty: readonly Punkt[]): Punkt[] {
  const [a, b] = punkty as [Punkt, Punkt];
  const n = punkty.length === 2 ? [{ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) }, { x: Math.max(a.x, b.x), y: Math.min(a.y, b.y) }, { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) }, { x: Math.min(a.x, b.x), y: Math.max(a.y, b.y) }] : [...punkty];
  return podwojnePole(n) < 0 ? n.reverse() : n;
}

/** Obrys na pustej kartce, a w środku istniejącego otwór. `null` = takiego kształtu nie da się wyciąć. */
export function dodajObrys(p: Powierzchnia, punkty: readonly Punkt[]): { p: Powierzchnia; otwor: string | null } | null {
  const n = rogi(punkty);
  if (p.obrys.length === 0) {
    const nazwy = wolneLitery(p, n.length);
    const nowy = { ...p, obrys: n.map((v, i): Naroze => ({ id: nazwy[i]!, x: v.x, y: v.y })) };
    return bladKsztaltu(nowy) ? null : { p: nowy, otwor: null };
  }
  const id = nowyId(p, 'O');
  const o: Otwor = { id, ksztalt: 'wielokat', naroza: n.map((v, i) => ({ id: `${id}${String.fromCharCode(97 + i)}`, x: v.x, y: v.y })) };
  const nowy = { ...p, otwory: [...p.otwory, o] };
  return bladKsztaltu(nowy) ? null : { p: nowy, otwor: id };
}

/**
 * Drzwi, czyli prostokąt, który przecina jedną krawędź obrysu. Otwór nie może jej dotykać, więc staje się wcięciem w obrysie,
 * a to, co stało dalej na tej krawędzi, przechodzi na jej drugi kawałek. `null` = to nie są drzwi.
 */
export function wytnijDrzwi<P extends Powierzchnia>(p: P, [a, b]: readonly [Punkt, Punkt]): P | null {
  const r = obszar([a, b]);
  for (const [i, od] of p.obrys.entries()) {
    const dokad = p.obrys[(i + 1) % p.obrys.length]!;
    const os = Math.abs(od.y - dokad.y) < 1e-6 ? 'x' : Math.abs(od.x - dokad.x) < 1e-6 ? 'y' : null;
    if (!os) continue;
    const [r0, r1, w0, w1, linia] = os === 'x' ? [r.x0, r.x1, r.y0, r.y1, od.y] : [r.y0, r.y1, r.x0, r.x1, od.x];
    if (r0 <= Math.min(od[os], dokad[os]) + NAJWEZEJ || r1 >= Math.max(od[os], dokad[os]) - NAJWEZEJ || w0 >= linia || w1 <= linia) continue;
    const punkt = (v: number, w: number): Punkt => (os === 'x' ? { x: v, y: w } : { x: w, y: v });
    // W głąb betonu jest ten z dwóch brzegów prostokąta, który leży w środku obrysu.
    const wGlab = [w0, w1].find((w) => wewnatrz(p.obrys, punkt((r0 + r1) / 2, w)));
    if (wGlab === undefined) continue;
    const rosnie = dokad[os] > od[os];
    const [pierwszy, drugi] = rosnie ? [r0, r1] : [r1, r0];
    const nazwy = wolneLitery(p, 4);
    const nowe = [punkt(pierwszy, linia), punkt(pierwszy, wGlab), punkt(drugi, wGlab), punkt(drugi, linia)].map((v, j): Naroze => ({ id: nazwy[j]!, x: doCm(v.x), y: doCm(v.y) }));
    const [s1, s2] = [Math.abs(nowe[0]!.x - od.x) + Math.abs(nowe[0]!.y - od.y), Math.abs(nowe[3]!.x - od.x) + Math.abs(nowe[3]!.y - od.y)];
    const l = odleglosc(od, dokad);
    const przenies = <T extends object>(v: T): T[] => {
      if (!('krawedz' in v) || v.krawedz !== od.id) return [v];
      if ('s' in v) { const s = v.s as number; return [s > (s1 + s2) / 2 ? { ...v, krawedz: nowe[3]!.id, s: Math.max(s - s2, 0) } : { ...v, s: Math.min(s, s1) }]; }
      const q = v as unknown as { id: string; od?: number; do?: number };
      const [x, y] = [q.od ?? 0, q.do ?? l];
      // Obciążenie i podpora na całej krawędzi zostają po obu stronach drzwi.
      const czesci = [...(x < s1 - 0.05 ? [{ ...v, od: x, do: Math.min(y, s1) }] : []), ...(y > s2 + 0.05 ? [{ ...v, krawedz: nowe[3]!.id, od: Math.max(x - s2, 0), do: y - s2 }] : [])];
      return czesci.map((c, j) => (j === 0 ? c : { ...c, id: `${q.id}${nowe[3]!.id}` }));
    };
    const nowy = { ...p, obrys: [...p.obrys.slice(0, i + 1), ...nowe, ...p.obrys.slice(i + 1)], podpory: (p.podpory as Podpora[]).flatMap(przenies), obciazenia: (p.obciazenia as Obciazenie[]).flatMap(przenies) } as P;
    if (!bladKsztaltu(nowy)) return uporzadkuj(nowy);
  }
  return null;
}
export const wSrodku = (p: Pick<Powierzchnia, 'obrys'>, q: Punkt): boolean => p.obrys.length > 0 && wewnatrz(p.obrys, q);

// ---------------------------------------------------------------- podpory

export type RodzajPodparcia = 'nieprzesuwna' | 'przesuwna' | 'krawedz' | 'podparta' | 'utwierdzona' | 'slup';
export function rodzajPodpory(p: Powierzchnia, v: Podpora): RodzajPodparcia {
  if (p.praca === 'plyta') return v.rodzaj === 'krawedz' && 'obrot' in v && v.obrot !== 'wolny' ? 'utwierdzona' : v.rodzaj === 'slup' ? 'slup' : 'podparta';
  return v.rodzaj === 'krawedz' ? 'krawedz' : 'x' in v && v.x === 'wolny' ? 'przesuwna' : 'nieprzesuwna';
}

export const SZEROKOSC_SLUPA = 400;
/** Podpora w miejscu wskazanym na krawędzi, a w płycie także słup w środku. */
export function dodajPodpore(p: Powierzchnia, q: Punkt, rodzaj: RodzajPodparcia): { p: Powierzchnia; id: string } | null {
  const id = nowyId(p, 'P');
  if (p.praca === 'plyta' && rodzaj === 'slup') return wSrodku(p, q) ? { p: { ...p, podpory: [...p.podpory, { id, rodzaj: 'slup', x: doCm(q.x), y: doCm(q.y), a: SZEROKOSC_SLUPA, b: SZEROKOSC_SLUPA, ugiecie: 'zablokowany' }] }, id } : null;
  const naj = najblizszaKrawedz(p, q, (k) => p.obrys.some((v) => v.id === k.id), woli(p, -1));
  if (!naj) return null;
  if (p.praca === 'plyta') {
    const jest = p.podpory.find((v) => v.rodzaj === 'krawedz' && v.krawedz === naj.k.id);
    const nowa: PodporaPlyty = { id: jest?.id ?? id, rodzaj: 'krawedz', krawedz: naj.k.id, ugiecie: 'zablokowany', obrot: rodzaj === 'utwierdzona' ? 'zablokowany' : 'wolny', ...(lezy(p) && { tylkoDociska: true }) };
    return { p: { ...p, podpory: [...p.podpory.filter((v) => v !== jest), nowa] }, id: nowa.id };
  }
  const x = rodzaj === 'przesuwna' ? 'wolny' : 'zablokowany';
  const nowa: PodporaTarczy = rodzaj === 'krawedz' ? { id, rodzaj: 'krawedz', krawedz: naj.k.id, x, y: 'zablokowany' }
    : { id, rodzaj: 'slup', krawedz: naj.k.id, s: wPodkladce(naj.s, naj.k.dlugosc, SZEROKOSC_SLUPA), szerokosc: SZEROKOSC_SLUPA, x, y: 'zablokowany' };
  // Podpora na całej krawędzi zastępuje to, co na niej stało.
  const reszta = rodzaj === 'krawedz' ? p.podpory.filter((v) => v.krawedz !== naj.k.id) : p.podpory.filter((v) => !(v.rodzaj === 'krawedz' && v.krawedz === naj.k.id));
  return { p: { ...p, podpory: [...reszta, nowa] }, id };
}
/** Słup i siła nie wystają poza krawędź. */
export const wPodkladce = (s: number, dlugosc: number, szerokosc: number): number => { const pol = Math.min(szerokosc / 2000, dlugosc / 2); return doCm(Math.min(Math.max(s, pol), dlugosc - pol)); };

/** Dwa słupy pod ścianą albo podparcie płyty na całym obwodzie: od tego zaczyna większość zadań. */
export function podeprzyjZwykle(p: Powierzchnia): Powierzchnia {
  if (p.praca === 'plyta') return { ...p, podpory: p.obrys.map((v, i) => ({ id: `P${i + 1}`, rodzaj: 'krawedz', krawedz: v.id, ugiecie: 'zablokowany', obrot: 'wolny' })) };
  const { y0 } = obszar(p.obrys);
  const dol = krawedzieKsztaltu({ obrys: p.obrys, otwory: [] }).filter((k) => Math.abs(k.a.y - y0) < 1e-6 && Math.abs(k.b.y - y0) < 1e-6);
  if (dol.length === 0) return p;
  const [pierwsza, ostatnia] = [dol.reduce((a, b) => (b.a.x < a.a.x ? b : a)), dol.reduce((a, b) => (b.b.x > a.b.x ? b : a))];
  const slup = (id: string, k: Krawedz, s: number, x: 'wolny' | 'zablokowany'): PodporaTarczy => ({ id, rodzaj: 'slup', krawedz: k.id, s: wPodkladce(s, k.dlugosc, SZEROKOSC_SLUPA), szerokosc: SZEROKOSC_SLUPA, x, y: 'zablokowany' });
  return { ...p, podpory: [slup('P1', pierwsza, 0, 'zablokowany'), slup('P2', ostatnia, ostatnia.dlugosc, 'wolny')] };
}

export function zmienRodzajPodpory(p: Powierzchnia, id: string, rodzaj: RodzajPodparcia): Powierzchnia {
  if (p.praca === 'plyta') return { ...p, podpory: p.podpory.map((v) => (v.id === id && v.rodzaj === 'krawedz' ? { ...v, obrot: rodzaj === 'utwierdzona' ? 'zablokowany' : 'wolny' } : v)) };
  return {
    ...p, podpory: p.podpory.map((v): PodporaTarczy => {
      if (v.id !== id) return v;
      if (rodzaj === 'krawedz') return { id, rodzaj: 'krawedz', krawedz: v.krawedz, x: 'zablokowany', y: 'zablokowany' };
      const x = rodzaj === 'przesuwna' ? 'wolny' : 'zablokowany';
      const l = krawedz(p, v.krawedz)!.dlugosc;
      return v.rodzaj === 'slup' ? { ...v, x } : { id, rodzaj: 'slup', krawedz: v.krawedz, s: l / 2, szerokosc: SZEROKOSC_SLUPA, x, y: 'zablokowany' };
    }),
  };
}

/** Naroża swobodnie podpartej płyty chcą się unieść. Albo coś je przytrzymuje, albo płyta tylko leży. */
export const lezy = (p: Plyta): boolean => p.podpory.some((v) => v.rodzaj !== 'slup' && v.tylkoDociska);
export const ustawLezenie = (p: Plyta, tak: boolean): Plyta => ({ ...p, podpory: p.podpory.map((v): PodporaPlyty => { if (v.rodzaj === 'slup' || trzymaSrednio(v)) return v; const { tylkoDociska: _, ...bez } = v; return tak ? { ...bez, tylkoDociska: true } : bez; }) });

export type Brzeg = 'luk' | 'proste' | 'niewybrany';

export function brzegPlyty(p: Plyta): Brzeg | null {
  const podpory = podporyNaLukach(p).flatMap((q) => q.podpory);

  if (podpory.length === 0) return null;

  if (podpory.some((v) => v.luk === undefined)) return 'niewybrany';

  return podpory.every((v) => v.luk) ? 'luk' : 'proste';
}

export function ustawBrzeg(p: Plyta, luk: boolean): Plyta {
  const naLukach = new Set(podporyNaLukach(p).flatMap((q) => q.podpory.map((v) => v.id)));

  const wybrana = (v: PodporaPlyty): PodporaPlyty => {
    if (v.rodzaj !== 'krawedz' || !naLukach.has(v.id)) return v;

    const { tylkoDociska, ...bez } = v;

    return luk || !tylkoDociska ? { ...bez, luk } : { ...bez, tylkoDociska, luk };
  };

  return { ...p, podpory: p.podpory.map(wybrana) };
}

/** Podpora, siła i obciążenie idą za ręką po krawędzi, a gdy ręka zbliży się do innej, przeskakują na nią. */
export function przesunPoKrawedzi<P extends Powierzchnia>(p: P, id: string, q: Punkt): P {
  const przesun = <T extends { id: string }>(v: T): T => {
    if (v.id !== id) return v;
    if (!('krawedz' in v) || !('s' in v)) return 'x' in v && typeof v.x === 'number' && wSrodku(p, q) ? { ...v, x: doCm(q.x), y: doCm(q.y) } : v;
    const swoja = najblizszaKrawedz(p, q, (k) => k.id === v.krawedz);
    const inna = najblizszaKrawedz(p, q);
    const naj = inna && swoja && inna.d < swoja.d - 0.25 ? inna : swoja;
    return naj ? { ...v, krawedz: naj.k.id, s: wPodkladce(naj.s, naj.k.dlugosc, 'szerokosc' in v ? (v.szerokosc as number) : 0) } : v;
  };
  return { ...p, podpory: (p.podpory as Podpora[]).map(przesun), obciazenia: (p.obciazenia as Obciazenie[]).map(przesun) } as P;
}

// ---------------------------------------------------------------- obciążenia

/**
 * Przypadek z takim pochodzeniem. Obciążenia stałe działają razem. Każde zmienne ma własny przypadek, bo może działać samo,
 * a tam, gdzie pomaga, norma każe je pominąć. @param swoje obciążenie, które ma do niego trafić, gdy już jest w dokumencie
 */
function zPrzypadkiem<P extends Powierzchnia>(p: P, dzialanie: IdOddzialywania, swoje?: string): { p: P; id: string } {
  const wspolny = TABELA_ODDZIALYWAN[dzialanie].grupa === 'stale';
  const jest = p.przypadki.find((v) => v.dzialanie === dzialanie && !v.ciezarWlasny && (wspolny || !p.obciazenia.some((o) => o.przypadek === v.id && o.id !== swoje)));
  if (jest) return { p, id: jest.id };
  const id = nowyId(p, 'z');
  return { p: { ...p, przypadki: [...p.przypadki, { id, nazwa: '', dzialanie }] }, id };
}
export const pochodzenie = (p: Powierzchnia, o: Obciazenie): IdOddzialywania => p.przypadki.find((v) => v.id === o.przypadek)!.dzialanie;
export function ustawPochodzenie(p0: Powierzchnia, id: string, dzialanie: IdOddzialywania): Powierzchnia {
  const { p, id: przypadek } = zPrzypadkiem(p0, dzialanie, id);
  return bezPustychPrzypadkow(zmienObciazenie(p, id, (o) => ({ ...o, przypadek })));
}
/** Zostaje zawsze jeden, bo schemat wymaga, żeby następne obciążenie miało do czego należeć. */
const bezPustychPrzypadkow = (p: Powierzchnia): Powierzchnia => { const uzyte = p.przypadki.filter((v) => v.ciezarWlasny || p.obciazenia.some((o) => o.przypadek === v.id)); return { ...p, przypadki: uzyte.length > 0 ? uzyte : p.przypadki.slice(0, 1) }; };

export const zmienObciazenie = (p: Powierzchnia, id: string, f: (o: Obciazenie) => Obciazenie): Powierzchnia => ({ ...p, obciazenia: (p.obciazenia as Obciazenie[]).map((o) => (o.id === id ? f(o) : o)) }) as Powierzchnia;
export const zmienPodpore = (p: Powierzchnia, id: string, f: (v: Podpora) => Podpora): Powierzchnia => ({ ...p, podpory: (p.podpory as Podpora[]).map((v) => (v.id === id ? f(v) : v)) }) as Powierzchnia;

export const ID_CIEZARU = 'ciezarWlasny';
export const maCiezar = (p: Powierzchnia): boolean => p.przypadki.some((v) => v.ciezarWlasny);
export function zCiezarem(p: Powierzchnia, tak: boolean): Powierzchnia {
  const bez = p.przypadki.filter((v) => !v.ciezarWlasny);
  const przypadki = tak ? [...bez, { id: ID_CIEZARU, nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true } as const] : bez;
  return { ...p, przypadki: przypadki.length > 0 ? przypadki : [{ id: nowyId(p, 'z'), nazwa: '', dzialanie: 'G' }] };
}

const SZEROKOSC_SILY = 300;
export function dodajSile(p0: Powierzchnia, q: Punkt, P: number): { p: Powierzchnia; id: string } | null {
  const { p, id: przypadek } = zPrzypadkiem(p0, p0.przypadki.find((v) => !v.ciezarWlasny)?.dzialanie ?? 'G');
  const id = nowyId(p, 'F');
  // W płycie siła zaczyna bez śladu, tak jak w zadaniach. Program sam powie, co z tego wynika.
  if (p.praca === 'plyta') return wSrodku(p, q) ? { p: { ...p, obciazenia: [...p.obciazenia, { id, rodzaj: 'sila', przypadek, x: doCm(q.x), y: doCm(q.y), P }] }, id } : null;
  const naj = najblizszaKrawedz(p, q, undefined, woli(p, 1));
  return naj && { p: { ...p, obciazenia: [...p.obciazenia, { id, rodzaj: 'sila', przypadek, krawedz: naj.k.id, s: wPodkladce(naj.s, naj.k.dlugosc, SZEROKOSC_SILY), P, szerokosc: SZEROKOSC_SILY }] }, id };
}
/** Klik kładzie obciążenie na całej krawędzi albo na całej płycie, a pociągnięty prostokąt tylko na jej części. */
export function dodajRozlozone(p0: Powierzchnia, q: Punkt, wartosc: number, czesc: readonly Punkt[] | null): { p: Powierzchnia; id: string } | null {
  const { p, id: przypadek } = zPrzypadkiem(p0, p0.przypadki.find((v) => !v.ciezarWlasny)?.dzialanie ?? 'G');
  if (p.praca === 'plyta') {
    const jest = czesc ? undefined : p.obciazenia.find((o) => o.rodzaj === 'powierzchniowe' && !o.obszar);
    if (jest) return { p: p0, id: jest.id };
    if (!czesc && !wSrodku(p, q)) return null;
    const id = nowyId(p, 'q');
    return { p: { ...p, obciazenia: [...p.obciazenia, { id, rodzaj: 'powierzchniowe', przypadek, q: wartosc, ...(czesc && { obszar: czesc.map(({ x, y }) => ({ x, y })) }) }] }, id };
  }
  const naj = najblizszaKrawedz(p, q, undefined, woli(p, 1));
  if (!naj) return null;
  const jest = p.obciazenia.find((o) => o.rodzaj === 'krawedziowe' && o.krawedz === naj.k.id);
  if (jest) return { p: p0, id: jest.id };
  const id = nowyId(p, 'q');
  return { p: { ...p, obciazenia: [...p.obciazenia, { id, rodzaj: 'krawedziowe', przypadek, krawedz: naj.k.id, q: wartosc }] }, id };
}

// ---------------------------------------------------------------- kratownica i usuwanie

/** Pręt o mniejszym nachyleniu niż to uważamy za poziomy albo pionowy. */
const PRAWIE_PROSTO = 0.06;
/** Węzły połączone z tym prętami w kierunku `os`, jeden za drugim. */
function wLinii(k: Kratownica, id: string, os: 'x' | 'y'): Set<string> {
  const w = new Map(k.wezly.map((v) => [v.id, v]));
  const wynik = new Set([id]);
  for (const v of wynik) for (const r of k.prety) {
    if (r.od !== v && r.do !== v) continue;
    const [a, b] = [w.get(r.od)!, w.get(r.do)!];
    const [dx, dy] = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
    if ((os === 'x' ? dy : dx) < PRAWIE_PROSTO * Math.hypot(dx, dy)) wynik.add(r.od === v ? r.do : r.od);
  }
  return wynik;
}
/**
 * Węzeł kratownicy idzie za ręką. Pręty poziome i pionowe takie zostają, więc cały pas podnosi się razem, a wieszak przesuwa się w całości: tak kładzie się
 * zbrojenie, a kratownica bez przekątnej w środkowym polu nie traci równowagi od pierwszego ruchu. `sam` rusza tylko ten jeden węzeł.
 * Gdy którykolwiek wyszedłby z betonu, wszystko stoi.
 */
export function przesunWezel(p: Pick<Powierzchnia, 'obrys' | 'otwory'>, k: Kratownica, id: string, q: Punkt, sam = false): Kratownica {
  const stary = k.wezly.find((v) => v.id === id);
  if (!stary) return k;
  const [dx, dy] = [q.x - stary.x, q.y - stary.y];
  const [wPionie, wPoziomie] = sam ? [new Set([id]), new Set([id])] : [wLinii(k, id, 'y'), wLinii(k, id, 'x')];
  const mm = (v: number) => Math.round(v * 1000) / 1000;
  const wezly = k.wezly.map((v) => { const [x, y] = [wPionie.has(v.id) ? mm(v.x + dx) : v.x, wPoziomie.has(v.id) ? mm(v.y + dy) : v.y]; return x === v.x && y === v.y ? v : { ...v, x, y }; });
  return wezly.every((v, i) => v === k.wezly[i] || wBetonie(p, v)) ? { ...k, wezly } : k;
}
const nowyWKratownicy = (lista: readonly { id: string }[], poczatek: string): string => { for (let i = 1; ; i++) if (!lista.some((v) => v.id === `${poczatek}${i}`)) return `${poczatek}${i}`; };
/** Pręt między dwoma miejscami. Tam, gdzie nie ma węzła, powstaje nowy. */
export function dodajPretKratownicy(k: Kratownica, od: string | Punkt, dokad: string | Punkt): Kratownica {
  let wezly = k.wezly;
  const wezel = (q: string | Punkt): string => {
    if (typeof q === 'string') return q;
    const id = nowyWKratownicy(wezly, 'K');
    wezly = [...wezly, { id, x: doCm(q.x), y: doCm(q.y) }];
    return id;
  };
  const [a, b] = [wezel(od), wezel(dokad)];
  if (a === b || k.prety.some((r) => (r.od === a && r.do === b) || (r.od === b && r.do === a))) return k;
  return { wezly, prety: [...k.prety, { id: nowyWKratownicy(k.prety, 'p'), od: a, do: b }] };
}
/** Węzeł przypięty do podpory albo do obciążenia zostaje, bo siła musi mieć dokąd przejść. */
export function usunZKratownicy(k: Kratownica, co: 'wezel' | 'pret', id: string): Kratownica {
  const prety = k.prety.filter((r) => (co === 'pret' ? r.id !== id : r.od !== id && r.do !== id));
  if (prety.length === 0) return k;
  const potrzebny = (v: Kratownica['wezly'][number]) => (v.na?.length ?? 0) > 0 || prety.some((r) => r.od === v.id || r.do === v.id);
  return { prety, wezly: k.wezly.filter(potrzebny) };
}

/** Podpora i obciążenie znikają także z węzłów kratownicy, które je przejmowały. */
export function usun(p: Powierzchnia, id: string): Powierzchnia {
  const nowy = bezPustychPrzypadkow({ ...p, otwory: p.otwory.filter((o) => o.id !== id), podpory: (p.podpory as Podpora[]).filter((v) => v.id !== id), obciazenia: (p.obciazenia as Obciazenie[]).filter((v) => v.id !== id) } as Powierzchnia);
  const k = nowy.praca === 'tarcza' ? nowy.kratownica : undefined;
  if (!k || nowy.praca !== 'tarcza') return uporzadkuj(nowy);
  return uporzadkuj({ ...nowy, kratownica: { ...k, wezly: k.wezly.map(({ na, ...v }) => { const zostaje = na?.filter((q) => q !== id); return zostaje && zostaje.length > 0 ? { ...v, na: zostaje } : v; }) } });
}
export const bezKratownicy = ({ kratownica: _k, ...p }: Tarcza): Tarcza => p;

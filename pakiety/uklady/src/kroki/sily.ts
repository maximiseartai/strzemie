/** Siły, z których składają się równania równowagi: obciążenia zebrane do wypadkowych, reakcje i to, czym pręty działają na węzły. */
import type { Model } from '../model.ts';
import type { ObciazenieUkladu } from '../schemat.ts';
import { rozlozObciazenia } from '../statyka/obciazenia.ts';
import { SKLADOWE } from '../statyka/pret.ts';
import type { Stan } from '../statyka/rozwiaz.ts';
import { zlozStany, type Policzony } from '../wyniki.ts';

export type Trojka = [number, number, number];

/** Siła i moment w jednym miejscu, w osiach globalnych, prawoskrętnie. */
export interface Dzialanie {
  co: 'obciazenie' | 'reakcja' | 'pret';
  /** Id obciążenia, węzła z podporą albo pręta. */
  id: string;
  nazwa: string;
  gdzie: Trojka;
  sila: Trojka;
  moment: Trojka;
}

/** Układ z obciążeniami, na które patrzymy: każde ze swoim mnożnikiem. */
export interface Rachunek {
  wynik: Policzony;
  stan: Stan;
  /** Po jednym na przypadek. */
  mnozniki: readonly number[];
}

export const rachunek = (wynik: Policzony, mnozniki: readonly number[] = wynik.stany.map(() => 1)): Rachunek => ({ wynik, mnozniki, stan: zlozStany(wynik.stany, mnozniki) });

const krzyz = (a: Trojka, b: Trojka): Trojka => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const miejsceWezla = ({ wezly }: Model, w: number): Trojka => [wezly[w]!.x, wezly[w]!.y, wezly[w]!.z];
const minus = (a: Trojka, b: Trojka): Trojka => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const niezerowe = (v: readonly number[], skala = 1) => v.some((q) => Math.abs(q) > 1e-9 * skala);

/** Moment działania względem punktu. */
export function momentWzgledem(d: Dzialanie, punkt: Trojka): Trojka {
  const m = krzyz(minus(d.gdzie, punkt), d.sila);
  return [d.moment[0] + m[0], d.moment[1] + m[1], d.moment[2] + m[2]];
}

/** Kawałek konstrukcji, na przykład wszystko po jednej stronie przegubu. Numery prętów i węzłów. */
export interface Kawalek { prety: ReadonlySet<number>; wezly: ReadonlySet<number> }

/** Wypadkowa każdego obciążenia, tam gdzie przecina swój pręt. Ciężar własny to po jednej sile na przypadek. @param z tylko to, co leży na tym kawałku */
export function wypadkoweObciazen({ wynik: { model }, mnozniki }: Rachunek, z?: Kawalek): Dzialanie[] {
  const { uklad } = model;
  const mnoznik = new Map(uklad.przypadki.map((p, i) => [p.id, mnozniki[i]!]));
  const jedno = (o: ObciazenieUkladu | null, idPrzypadku: string): Omit<Dzialanie, 'co' | 'id' | 'nazwa'>[] => {
    const przypadek = uklad.przypadki.find((p) => p.id === idPrzypadku)!;
    const { ciezarWlasny: _, ...bezCiezaru } = przypadek;
    const rozlozone = rozlozObciazenia({ ...model, uklad: { ...uklad, przypadki: [o ? bezCiezaru : przypadek], obciazenia: o ? [o] : [] } });
    return wypadkowe(model, rozlozone.przypadki[0]!, rozlozone.granice, mnoznik.get(idPrzypadku)!, z);
  };
  return [
    ...uklad.przypadki.flatMap((p) => (p.ciezarWlasny ? jedno(null, p.id).map((d): Dzialanie => ({ co: 'obciazenie', id: p.id, nazwa: p.nazwa, ...d })) : [])),
    ...uklad.obciazenia.flatMap((o) => jedno(o, o.przypadek).map((d): Dzialanie => ({ co: 'obciazenie', id: o.id, nazwa: o.nazwa || o.id, ...d }))),
  ].filter((d) => niezerowe([...d.sila, ...d.moment]));
}

function wypadkowe(model: Model, { prety, wezly }: ReturnType<typeof rozlozObciazenia>['przypadki'][number], granice: readonly Float64Array[], c: number, z?: Kawalek): Omit<Dzialanie, 'co' | 'id' | 'nazwa'>[] {
  let F: Trojka = [0, 0, 0];
  let M: Trojka = [0, 0, 0];
  const dodaj = (sila: Trojka, moment: Trojka, gdzie: Trojka) => {
    const m = krzyz(gdzie, sila);
    F = [F[0] + c * sila[0], F[1] + c * sila[1], F[2] + c * sila[2]];
    M = [M[0] + c * (moment[0] + m[0]), M[1] + c * (moment[1] + m[1]), M[2] + c * (moment[2] + m[2])];
  };
  prety.forEach((o, nr) => {
    if (!o || (z && !z.prety.has(nr))) return;
    const { osie, od } = model.prety[nr]!;
    const a = miejsceWezla(model, od);
    const g = granice[nr]!;
    // Składowe obciążenia pręta: wzdłuż, w dół, w bok, skręcająca i dwa momenty, które podnoszą M w bok i M.
    const zPreta = (s: ArrayLike<number>, i: number, ile: number, x: number) => {
      const wOsi = (p: number, q: number, r: number): Trojka => [0, 1, 2].map((k) => ile * (osie[k]! * p + osie[3 + k]! * q + osie[6 + k]! * r)) as Trojka;
      dodaj(wOsi(s[i]!, -s[i + 1]!, s[i + 2]!), wOsi(s[i + 3]!, -s[i + 4]!, -s[i + 5]!), [a[0] + osie[0]! * x, a[1] + osie[1]! * x, a[2] + osie[2]! * x]);
    };
    for (let j = 0; j < g.length; j++) {
      if (o.skoki) zPreta(o.skoki, j * SKLADOWE, 1, g[j]!);
      if (!o.ciagle || j === g.length - 1) continue;
      const h = g[j + 1]! - g[j]!;
      const i = 2 * j * SKLADOWE;
      // Część stała działa w połowie przedziału, a narastająca w dwóch trzecich.
      zPreta(o.ciagle, i, h, g[j]! + h / 2);
      zPreta(o.ciagle, i + SKLADOWE, (h * h) / 2, g[j]! + (2 * h) / 3);
    }
  });
  model.wezly.forEach((_, w) => {
    if (z && !z.wezly.has(w)) return;
    const v = wOsiachGlobalnych(model, wezly, w);
    if (niezerowe([...v.sila, ...v.moment])) dodaj(v.sila, v.moment, miejsceWezla(model, w));
  });
  const F2 = F[0] ** 2 + F[1] ** 2 + F[2] ** 2;
  if (F2 < 1e-18) return [{ gdzie: [0, 0, 0], sila: F, moment: M }];
  // Punkt na linii działania najbliższy początkowi układu, a z momentu zostaje tylko część równoległa do siły.
  const r = krzyz(F, M).map((v) => v / F2) as Trojka;
  const wzdluz = (M[0] * F[0] + M[1] * F[1] + M[2] * F[2]) / F2;
  return [{ gdzie: r, sila: F, moment: F.map((v) => (Math.abs(wzdluz) < 1e-12 ? 0 : v * wzdluz)) as Trojka }];
}

/** Siła i moment węzła z tablicy w osiach węzła. */
function wOsiachGlobalnych({ osieWezlow }: Model, t: Float64Array, w: number): { sila: Trojka; moment: Trojka } {
  const o = osieWezlow[w];
  const obroc = (i: number): Trojka => [0, 1, 2].map((k) => (o ? o[k]! * t[i]! + o[3 + k]! * t[i + 1]! + o[6 + k]! * t[i + 2]! : t[i + k]!)) as Trojka;
  return { sila: obroc(6 * w), moment: obroc(6 * w + 3) };
}

export const reakcjeUkladu = ({ wynik: { model }, stan }: Rachunek): Dzialanie[] => model.wezly.flatMap((w, i): Dzialanie[] => (w.podpora ? [{
  co: 'reakcja', id: w.id, nazwa: `Podpora ${w.id}`, gdzie: miejsceWezla(model, i),
  sila: [...stan.reakcje.subarray(6 * i, 6 * i + 3)] as Trojka, moment: [...stan.reakcje.subarray(6 * i + 3, 6 * i + 6)] as Trojka,
}] : []));

/** Obciążenie przyłożone wprost do węzła. */
export function obciazenieWezla({ wynik: { model, obciazenia: { przypadki } }, mnozniki }: Rachunek, w: number): Dzialanie {
  const [sila, moment]: [Trojka, Trojka] = [[0, 0, 0], [0, 0, 0]];
  przypadki.forEach((p, c) => {
    const v = wOsiachGlobalnych(model, p.wezly, w);
    for (let k = 0; k < 3; k++) {
      sila[k]! += mnozniki[c]! * v.sila[k]!;
      moment[k]! += mnozniki[c]! * v.moment[k]!;
    }
  });
  return { co: 'obciazenie', id: model.wezly[w]!.id, nazwa: 'Obciążenie węzła', gdzie: miejsceWezla(model, w), sila, moment };
}

/** Wszystko, co działa na jeden węzeł po wycięciu go z konstrukcji. */
export function dzialaniaNaWezel(r: Rachunek, w: number): Dzialanie[] {
  const { wynik: { model }, stan } = r;
  const gdzie = miejsceWezla(model, w);
  const prety = model.prety.flatMap((p): Dzialanie[] => ([[p.od, 0], [p.do, 6]] as const).flatMap(([wezel, k]): Dzialanie[] => {
    if (wezel !== w) return [];
    const q = stan.konce.subarray(12 * p.nr + k, 12 * p.nr + k + 6);
    // Pręt działa na węzeł przeciwnie niż węzeł na pręt.
    const obroc = (i: number): Trojka => [0, 1, 2].map((j) => -(p.osie[j]! * q[i]! + p.osie[3 + j]! * q[i + 1]! + p.osie[6 + j]! * q[i + 2]!)) as Trojka;
    return [{ co: 'pret', id: p.dane.id, nazwa: `Pręt ${p.dane.id}`, gdzie, sila: obroc(0), moment: obroc(3) }];
  }));
  const laczniki = model.laczniki.flatMap((l, i): Dzialanie[] => (l.a !== w && l.b !== w ? [] : [{
    co: 'pret', id: model.uklad.laczniki![i]!.id, nazwa: `Łącznik ${model.uklad.laczniki![i]!.id}`, gdzie,
    sila: [...stan.laczniki.subarray(6 * i, 6 * i + 3)].map((v) => (l.b === w ? v : -v)) as Trojka, moment: [...stan.laczniki.subarray(6 * i + 3, 6 * i + 6)].map((v) => (l.b === w ? v : -v)) as Trojka,
  }]));
  const obciazenie = obciazenieWezla(r, w);
  return [...prety, ...laczniki, ...(niezerowe([...obciazenie.sila, ...obciazenie.moment]) ? [obciazenie] : []), ...reakcjeUkladu(r).filter((q) => q.id === model.wezly[w]!.id)];
}

/**
 * Obciążenia dokumentu rozłożone na pręty i węzły. Tutaj ciągi prętów, kąty i mimośrody zamieniają się na składowe w osiach każdego pręta,
 * tak samo, jak robi to belka w `statyka/belka.ts`.
 */
import { skladowe } from '@strzemie/silnik';
import type { Model, PretModelu } from '../model.ts';
import { iloczyn, kierunekSily, osMomentu, wektorowo, wiersz, type Osie, type Wektor } from '../osie.ts';
import { LUZ_NA_KONCU_M, RUCHY, type ObciazenieUkladu, type Ruch } from '../schemat.ts';
import { SKLADOWE, type ObciazeniePreta } from './pret.ts';

export interface ObciazeniePrzypadku {
  /** Po jednym na pręt, null = nic na nim nie leży. */
  prety: (ObciazeniePreta | null)[];
  /** Siły i momenty w węzłach, po sześć, w osiach węzła. */
  wezly: Float64Array;
  /** Wymuszone ruchy podpór w osiach węzła, m i rad. null = nie ma. */
  ruchPodpor: Float64Array | null;
}

/** Obciążenie, które nie działa w całości albo wcale. */
export interface Pominiete {
  idObciazenia: string;
  powod: 'pozaPretem' | 'kierunek' | 'brakPodpory' | 'brakWymiarow';
  samoWBok: boolean;
}

export interface RozlozoneObciazenia {
  przypadki: ObciazeniePrzypadku[];
  /** Miejsca na każdym pręcie, w których coś się zmienia, razem z końcami. Wspólne dla wszystkich przypadków, więc ich wyniki wolno dodawać. */
  granice: Float64Array[];
  pominiete: Pominiete[];
}

/** Położenia bliższe sobie to jedno miejsce, m. Tyle samo zaokrągla belka. */
const JEDNO_MIEJSCE = 1e-6;

type Skladowe6 = readonly number[];

const [BOK, ZGINANIE_W_BOK] = [2, 4];

const RUCHY_W_BOK: ReadonlySet<Ruch | undefined> = new Set<Ruch>(['z', 'wokolY']);

interface Surowe {
  skupione: { c: number; x: number; s: Skladowe6 }[];
  ciagle: { c: number; x1: number; x2: number; s1: Skladowe6; s2: Skladowe6 }[];
}

/** Część obciążenia w osiach pręta: wzdłuż, w dół przekroju i w bok. */
type WPrecie = readonly [wzdluz: number, pion: number, bok: number];

const wPrecie = (v: Wektor, osie: Osie): WPrecie => [iloczyn(v, wiersz(osie, 0)), -iloczyn(v, wiersz(osie, 1)), iloczyn(v, wiersz(osie, 2))];

/** Siła 1 z ramionami: linia działania obok środka daje skręcanie, a siła podłużna obok środka ciężkości zginanie. */
function zRamionami([wzdluz, pion, bok]: WPrecie, { yc, yScinania, zc }: PretModelu['cechy'], mimosrod: number, wysokosc: number | undefined): Skladowe6 {
  const e = mimosrod / 1000;
  const h = wysokosc === undefined ? null : wysokosc / 1000;
  return [
    wzdluz, pion, bok,
    pion * e + (h === null ? 0 : bok * (h - yScinania)),
    -wzdluz * (h === null ? e : e - zc),
    h === null ? 0 : wzdluz * (h - yc),
  ];
}

const razy = (s: Skladowe6, c: number): Skladowe6 => s.map((v) => v * c);

export function rozlozObciazenia(model: Model): RozlozoneObciazenia {
  const { uklad, prety, numerPreta, numerWezla, osieWezlow, ruchy } = model;
  const numerPrzypadku = new Map(uklad.przypadki.map((p, i) => [p.id, i]));
  const surowe: Surowe[] = prety.map(() => ({ skupione: [], ciagle: [] }));
  const pominiete: Pominiete[] = [];
  const pomin = (idObciazenia: string, powod: Pominiete['powod'], samoWBok = false) => {
    const juz = pominiete.find((p) => p.idObciazenia === idObciazenia && p.powod === powod);

    if (juz) juz.samoWBok &&= samoWBok;
    else pominiete.push({ idObciazenia, powod, samoWBok });
  };
  const przypadki = uklad.przypadki.map((): ObciazeniePrzypadku => ({ prety: prety.map(() => null), wezly: new Float64Array(6 * uklad.wezly.length), ruchPodpor: null }));
  const cieplo: { c: number; p: number; wydluzenie: number; krzywizna: number; krzywiznaBok: number }[] = [];

  /** Zostawia tylko to, co pręt w tym układzie w ogóle może przenieść. */
  const czynne = (o: { id: string } | null, { dziala }: PretModelu, s: Skladowe6): Skladowe6 => {
    const maski = [dziala.wzdluz, dziala.pion, dziala.bok, dziala.skret, dziala.bok, dziala.pion];
    if (s.every((v, i) => maski[i] || v === 0)) return s;
    const skala = Math.max(...s.map(Math.abs));
    const brakuje = s.flatMap((v, i) => (!maski[i] && Math.abs(v) > 1e-9 * skala ? [i] : []));

    if (o && brakuje.length > 0) pomin(o.id, 'kierunek', brakuje.every((i) => i === BOK || i === ZGINANIE_W_BOK));
    return s.map((v, i) => (maski[i] ? v : 0));
  };

  const ciag = (ids: readonly string[]): { p: PretModelu; od: number; do: number }[] => {
    let s = 0;
    return ids.map((id) => {
      const p = prety[numerPreta.get(id)!]!;
      const od = s;
      s += p.L;
      return { p, od, do: s };
    });
  };
  const przyciagnij = (x: number, L: number): number => (x <= JEDNO_MIEJSCE ? 0 : x >= L - JEDNO_MIEJSCE ? L : x);

  const skupione = (o: { id: string; prety: readonly string[] }, c: number, podane: number, s: (p: PretModelu) => Skladowe6) => {
    const kawalki = ciag(o.prety);
    const L = kawalki.at(-1)!.do;
    const x = Math.min(Math.max(podane, 0), L);
    if (Math.abs(x - podane) > LUZ_NA_KONCU_M) { pomin(o.id, 'pozaPretem'); return; }
    // Siła dokładnie w węźle należy do pręta, który się w nim zaczyna, tak jak w belce siła w przegubie do części po jego prawej.
    const k = kawalki.findLast((q) => x >= q.od - JEDNO_MIEJSCE)!;
    surowe[k.p.nr]!.skupione.push({ c, x: przyciagnij(x - k.od, k.p.L), s: czynne(o, k.p, s(k.p)) });
  };
  const ciagle = (o: { id: string; prety: readonly string[] }, c: number, xa: number, xb: number, qa: number, qb: number, s: (p: PretModelu) => Skladowe6) => {
    const [x1, x2, q1, q2] = xa <= xb ? [xa, xb, qa, qb] : [xb, xa, qb, qa];
    const kawalki = ciag(o.prety);
    if (x1 < -LUZ_NA_KONCU_M || x2 > kawalki.at(-1)!.do + LUZ_NA_KONCU_M) pomin(o.id, 'pozaPretem');
    if (x2 - x1 <= JEDNO_MIEJSCE) return;
    const q = (x: number) => q1 + ((q2 - q1) * (x - x1)) / (x2 - x1);
    for (const k of kawalki) {
      const [a, b] = [przyciagnij(Math.max(x1 - k.od, 0), k.p.L), przyciagnij(Math.min(x2 - k.od, k.p.L), k.p.L)];
      if (b - a <= JEDNO_MIEJSCE) continue;
      const jednostkowe = czynne(o, k.p, s(k.p));
      surowe[k.p.nr]!.ciagle.push({ c, x1: a, x2: b, s1: razy(jednostkowe, q(k.od + a)), s2: razy(jednostkowe, q(k.od + b)) });
    }
  };
  const doWezla = (o: { id: string }, c: number, w: number, przesuniecie: 0 | 3, v: Wektor) => {
    const osie = osieWezlow[w];
    const skala = Math.max(...v.map(Math.abs));
    for (let i = 0; i < 3; i++) {
      const s = osie ? iloczyn(v, wiersz(osie, i as 0 | 1 | 2)) : v[i]!;
      if (ruchy[przesuniecie + i]) przypadki[c]!.wezly[6 * w + przesuniecie + i]! += s;
      else if (Math.abs(s) > 1e-9 * skala) pomin(o.id, 'kierunek', RUCHY_W_BOK.has(RUCHY[przesuniecie + i]));
    }
  };

  uklad.przypadki.forEach((p, c) => {
    if (!p.ciezarWlasny) return;
    for (const pret of prety) {
      const { ciezar, yc, yScinania } = pret.cechy;
      if (ciezar === 0) continue;
      const [wzdluz, pion, bok] = wPrecie([0, -ciezar, 0], pret.osie);
      const s = czynne(null, pret, [wzdluz, pion, bok, bok * (yc - yScinania), 0, 0]);
      surowe[pret.nr]!.ciagle.push({ c, x1: 0, x2: pret.L, s1: s, s2: s });
    }
  });

  for (const o of uklad.obciazenia) {
    const c = numerPrzypadku.get(o.przypadek)!;
    switch (o.rodzaj) {
      case 'sila':
        skupione(o, c, o.x, (p) => razy(zRamionami(kierunekWPrecie(o, p), p.cechy, o.mimosrod ?? 0, o.wysokosc), o.P));
        break;
      case 'liniowe':
        ciagle(o, c, o.x1, o.x2, o.q1, o.q2, (p) => {
          const k = zRamionami(kierunekWPrecie(o, p), p.cechy, o.mimosrod ?? 0, o.wysokosc);
          return o.naRzut ? razy(k, naMetrPreta(o, p)) : k;
        });
        break;
      case 'moment':
        skupione(o, c, o.x, (p) => {
          if (o.wzgledem === 'preta') {
            const { pion, bok } = skladowe({ kat: o.kat }, 0);
            return [0, 0, 0, 0, o.M * bok, o.M * pion];
          }
          const v = osMomentu({ kat: o.kat });
          return [0, 0, 0, o.M * iloczyn(v, wiersz(p.osie, 0)), -o.M * iloczyn(v, wiersz(p.osie, 1)), -o.M * iloczyn(v, wiersz(p.osie, 2))];
        });
        break;
      case 'skrecajacy':
        skupione(o, c, o.x, () => [0, 0, 0, o.T, 0, 0]);
        break;
      case 'skrecajace_liniowe':
        ciagle(o, c, o.x1, o.x2, o.t1, o.t2, () => [0, 0, 0, 1, 0, 0]);
        break;
      case 'pojazd': {
        const dlugosc = ciag(o.prety).reduce((s, k) => s + k.p.L, 0);

        for (const { dx, P } of o.osie) {
          if (o.x + dx < -LUZ_NA_KONCU_M || o.x + dx > dlugosc + LUZ_NA_KONCU_M) continue;
          skupione(o, c, o.x + dx, (p) => {
            const [wzdluz, pion, bok] = wPrecie([0, -P, 0], p.osie);
            const x = wiersz(p.osie, 0);
            // Suwnica pcha poziomo, prostopadle do toru. Tor pionowy nie ma takiego kierunku.
            const wPoprzek = wektorowo(x, [0, 1, 0]);
            const dl = Math.hypot(...wPoprzek);
            const H = o.poziome && dl > 0 ? wPrecie(wPoprzek.map((v) => (v / dl) * o.poziome!.H) as unknown as Wektor, p.osie) : [0, 0, 0];
            const wBok = bok + H[2];
            const ramie = o.poziome ? (p.cechy.h ?? 0) + o.poziome.ramie / 1000 - p.cechy.yScinania : 0;
            return [wzdluz + H[0], pion + H[1], wBok, wBok * ramie, 0, 0];
          });
        }
        break;
      }
      case 'temperatura':
        for (const id of o.prety) {
          const p = prety[numerPreta.get(id)!]!;
          const { alfaT, h, b } = p.cechy;
          if ((o.roznica !== 0 && h === null) || ((o.roznicaBok ?? 0) !== 0 && b === null)) pomin(o.id, 'brakWymiarow');
          cieplo.push({
            c, p: p.nr, wydluzenie: p.dziala.wzdluz ? alfaT * (o.rownomierna ?? 0) : 0,
            // Cieplejsza góra wygina pręt w górę, cieplejszy przód ku patrzącemu.
            krzywizna: p.dziala.pion && h !== null ? (-alfaT * o.roznica) / h : 0,
            krzywiznaBok: p.dziala.bok && b !== null ? (alfaT * (o.roznicaBok ?? 0)) / b : 0,
          });
        }
        break;
      case 'silaWezla':
        doWezla(o, c, numerWezla.get(o.wezel)!, 0, kierunekSily(o).map((v) => v * o.P) as unknown as Wektor);
        break;
      case 'momentWezla':
        doWezla(o, c, numerWezla.get(o.wezel)!, 3, osMomentu(o).map((v) => v * o.M) as unknown as Wektor);
        break;
      case 'osiadanie': {
        const w = numerWezla.get(o.wezel)!;
        const podpora = uklad.wezly[w]!.podpora;
        const ruch = (przypadki[c]!.ruchPodpor ??= new Float64Array(6 * uklad.wezly.length));
        RUCHY.forEach((r, k) => {
          const v = o.ruch[r] ?? 0;
          if (v === 0) return;
          if (!podpora || podpora.wiezy[r] === 'wolny') pomin(o.id, 'brakPodpory');
          else if (!ruchy[k]) pomin(o.id, 'kierunek', RUCHY_W_BOK.has(r));
          else ruch[6 * w + k]! += v / 1000;
        });
        break;
      }
      default:
        o satisfies never;
    }
  }

  const granice = surowe.map((s, p) => miejsca(s, prety[p]!.L));
  surowe.forEach((s, p) => {
    const g = granice[p]!;
    const przedzialy = g.length - 1;
    const numer = (x: number) => { let i = 0; while (i < przedzialy && g[i]! < x - JEDNO_MIEJSCE / 2) i++; return i; };
    for (const { c, x, s: v } of s.skupione) {
      const t = (obciazenie(przypadki[c]!, p).skoki ??= new Float64Array((przedzialy + 1) * SKLADOWE));
      const i = numer(x) * SKLADOWE;
      for (let k = 0; k < SKLADOWE; k++) t[i + k]! += v[k]!;
    }
    for (const { c, x1, x2, s1, s2 } of s.ciagle) {
      const t = (obciazenie(przypadki[c]!, p).ciagle ??= new Float64Array(przedzialy * 2 * SKLADOWE));
      for (let j = numer(x1), koniec = numer(x2); j < koniec; j++) {
        for (let k = 0; k < SKLADOWE; k++) {
          const nachylenie = (s2[k]! - s1[k]!) / (x2 - x1);
          t[2 * j * SKLADOWE + k]! += s1[k]! + nachylenie * (g[j]! - x1);
          t[(2 * j + 1) * SKLADOWE + k]! += nachylenie;
        }
      }
    }
  });
  for (const { c, p, wydluzenie, krzywizna, krzywiznaBok } of cieplo) {
    const o = obciazenie(przypadki[c]!, p);
    o.wydluzenie += wydluzenie;
    o.krzywizna += krzywizna;
    o.krzywiznaBok += krzywiznaBok;
  }
  return { przypadki, granice, pominiete };
}

const obciazenie = (p: ObciazeniePrzypadku, pret: number): ObciazeniePreta =>
  (p.prety[pret] ??= { skoki: null, ciagle: null, wydluzenie: 0, krzywizna: 0, krzywiznaBok: 0 });

function kierunekWPrecie(o: Extract<ObciazenieUkladu, { rodzaj: 'sila' | 'liniowe' }>, p: PretModelu): WPrecie {
  if (o.wzgledem !== 'preta') return wPrecie(kierunekSily(o), p.osie);
  const { wzdluz, pion, bok } = skladowe(o, 0);
  return [wzdluz, pion, bok];
}

/** Ile metrów rzutu przypada na metr pręta. */
function naMetrPreta(o: Extract<ObciazenieUkladu, { rodzaj: 'liniowe' }>, p: PretModelu): number {
  const [wzdluz] = kierunekWPrecie(o, p);
  return Math.sqrt(Math.max(0, 1 - wzdluz * wzdluz));
}

function miejsca({ skupione, ciagle }: Surowe, L: number): Float64Array {
  if (skupione.length === 0 && ciagle.every((q) => q.x1 === 0 && q.x2 === L)) return Float64Array.of(0, L);
  const x = [...skupione.map((q) => q.x), ...ciagle.flatMap((q) => [q.x1, q.x2])].filter((v) => v > 0 && v < L).sort((a, b) => a - b);
  return Float64Array.from([0, ...x.filter((v, i) => i === 0 || v - x[i - 1]! > JEDNO_MIEJSCE / 2), L]);
}

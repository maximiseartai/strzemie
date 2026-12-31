/**
 * Geometria belki, która pękła: każda część osobno, z nierównym przełomem, prętami i strzemionami na wylot. Same liczby, bez karty graficznej.
 * Kształt pęknięcia bierze z tej samej funkcji co obliczenia ruchu, więc obraz i fizyka nie mogą się rozejść.
 */
import {
  oparcieWModelu, brzegPekniecia, nierownoscPrzelomu, odcinkiBetonu, srodekPekniecia, oparta, szerokoscSrodnikow, type Model, type Odlamek, type PrzebiegZniszczenia,
} from '@strzemie/silnik';
import { losowa, szum } from './rysy.ts';
import { osieStrzemienia, typyStrzemion, zbrojeniePolek } from './zbrojenie.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

const MM = 1e-3;
/** Chwila, która nigdy nie nadejdzie. */
const NIGDY = 1e9;

interface Siatka<Atrybut extends string = string> {
  /** Nazwa atrybutu i liczba składowych. */
  atrybuty: Record<Atrybut, { skladowe: number; dane: number[] }>;
  indeksy: number[];
}

type SiatkaBetonu = Siatka<'position' | 'normal' | 'aCzesc' | 'aPrzelom'>;

type SiatkaStali = Siatka<'position' | 'aOd' | 'aDo' | 'aOs' | 'aChwile' | 'aStyczna'>;

const nowaBetonu = (): SiatkaBetonu => ({
  atrybuty: { position: { skladowe: 3, dane: [] }, normal: { skladowe: 3, dane: [] }, aCzesc: { skladowe: 1, dane: [] }, aPrzelom: { skladowe: 1, dane: [] } }, indeksy: [],
});
const nowaStali = (): SiatkaStali => ({
  atrybuty: {
    position: { skladowe: 3, dane: [] }, aOd: { skladowe: 4, dane: [] }, aDo: { skladowe: 4, dane: [] }, aOs: { skladowe: 4, dane: [] },
    aChwile: { skladowe: 4, dane: [] }, aStyczna: { skladowe: 3, dane: [] },
  }, indeksy: [],
});

function wierzcholek({ atrybuty: a }: SiatkaBetonu, x: number, y: number, z: number, n: readonly number[], czesc: number, przelom: boolean): number {
  a.position.dane.push(x, y, z);
  a.normal.dane.push(...n);
  a.aCzesc.dane.push(czesc);
  return a.aPrzelom.dane.push(przelom ? 1 : 0) - 1;
}

/** Równe odcinki od 0 do 1, razem z końcami. */
const podzial = (ile: number) => Array.from({ length: ile + 1 }, (_, k) => k / ile);

/** Brzegi części z nierównością przełomu, wspólne dla betonu, prętów i rys. */
export interface Ciecia {
  lewy(czesc: number, y: number, z: number): number;
  prawy(czesc: number, y: number, z: number): number;
  /** Część, do której należy punkt prostej belki. */
  czescW(x: number, y: number, z: number): number;
  /** Przesuwa punkt na płaszczyznę, wzdłuż której odpadło naroże. null = w tym miejscu nic nie odpadło. */
  odprysk(x: number, y: number, z: number): [number, number, number] | null;
}

export function ciecia(model: Model, p: PrzebiegZniszczenia): Ciecia {
  const h = model.geometria.h * MM;
  const L = model.projekt.belka.dlugosc;
  const b = szerokoscSrodnikow(model);
  const ziarno = model.projekt.materialy.kruszywo * MM;
  /** Rysa omija ziarna kruszywa, więc nierówność jest rzędu ich połowy. */
  const przelom = (y: number, z: number, nr: number): number =>
    (szum(y / (0.16 * h), z / (0.16 * h), nr) - 0.5) * 0.05 * h + (szum(y / (1.6 * ziarno), z / (1.6 * ziarno), nr + 7) - 0.5) * 0.9 * ziarno
    + (szum(y / (0.6 * ziarno), z / (0.6 * ziarno), nr + 13) - 0.5) * 0.35 * ziarno;
  const brzeg = (nr: number, strona: 'lewa' | 'prawa', y: number, z: number): number => {
    const q = wymagane(p.pekniecia[nr], 'pęknięcie');
    const x = brzegPekniecia(q, h, b, strona, y, z);
    // Tam, gdzie między częściami wypadł beton, każda ma własny przełom.
    const wspolny = Math.abs(brzegPekniecia(q, h, b, 'lewa', y, z) - brzegPekniecia(q, h, b, 'prawa', y, z)) < 1e-6;
    return Math.min(Math.max(x + (q.t === null ? 0 : przelom(y, z, 31 * nr + (wspolny || strona === 'lewa' ? 0 : 5))), 0), L);
  };
  return {
    lewy: (i, y, z) => { const { lewe, odBetonu } = wymagane(p.czesci[i], 'część belki'); return lewe === null ? odBetonu : brzeg(lewe, 'prawa', y, z); },
    prawy: (i, y, z) => { const { prawe, doBetonu } = wymagane(p.czesci[i], 'część belki'); return prawe === null ? doBetonu : brzeg(prawe, 'lewa', y, z); },
    czescW(x, y, z) {
      let i = 0;
      for (const [j, c] of p.czesci.entries()) if (x > (c.lewe === null ? c.odX : srodekPekniecia(wymagane(p.pekniecia[c.lewe], 'pęknięcie'), h, b, y, z))) i = j;
      return i;
    },
    odprysk(x, y, z) {
      for (const { odprysk: o, t } of p.pekniecia) {
        if (!o || t === null || x < o.odX || x > o.doX || z * o.bok <= 0) continue;
        const kuKoncom = Math.min(1, (x - o.odX) / (0.12 * h), (o.doX - x) / (0.12 * h));
        const [by, bz] = [o.bokY * kuKoncom, o.bokZ * kuKoncom];
        const [odSpodu, odCzola] = [Math.abs(y - o.y), o.doZ - Math.abs(z)];
        if (odCzola < 1e-6 && odSpodu < by) return [x, y, o.bok * (o.doZ - bz * (1 - odSpodu / by) + 0.25 * przelom(x, y, 77))];
        if (odSpodu < 1e-6 && odCzola < bz) return [x, y, o.bok * (o.doZ - bz)];
      }
      return null;
    },
  };
}

/** Obrys i otwór tak, że beton leży po lewej stronie idącego. */
const konturyBetonu = ({ geometria: { obrys, otwor } }: Model) =>
  [obrys, ...(otwor ? [otwor.toReversed()] : [])].map((k) => k.map(({ y, z }) => ({ y: y * MM, z: z * MM })));

/** Ściany i czoła wszystkich części. */
function siatkaBetonu(model: Model, p: PrzebiegZniszczenia, { lewy, prawy, odprysk }: Ciecia): Siatka {
  const s = nowaBetonu();
  const h = model.geometria.h * MM;
  const kontury = konturyBetonu(model);
  /** Na poziomie oderwanych prętów przełom ma uskok, więc podział musi trafić tuż nad niego i tuż pod niego. */
  const poziomy = (y0: number, y1: number, ile: number) => {
    const t = podzial(ile).map((v) => y0 + (y1 - y0) * v);
    for (const q of p.pekniecia) if (q.odspojenieDo !== null && q.yPretow > y0 && q.yPretow < y1) t.push(q.yPretow - 1e-4, q.yPretow + 1e-4);
    return t.sort((a, b) => a - b);
  };
  p.czesci.forEach((c, i) => {
    const N = Math.max(12, Math.min(96, Math.ceil((c.doX - c.odX) / (0.08 * h))));
    for (const kontur of kontury) {
      kontur.forEach((a, k) => {
        const b = wymagane(kontur[(k + 1) % kontur.length], 'punkt konturu');
        const [dy, dz] = [b.y - a.y, b.z - a.z];
        const dl = Math.hypot(dy, dz);
        const pion = Math.abs(dy) > 1e-9;
        const ile = pion ? Math.max(4, Math.round((28 * Math.abs(dy)) / h)) : 14;
        const wzdluz = pion && kontur === kontury[0]
          ? poziomy(Math.min(a.y, b.y), Math.max(a.y, b.y), ile).map((y) => (y - a.y) / dy).sort((q, r) => q - r) : podzial(ile);
        const normalna = [0, -dz / dl, dy / dl];
        let poprzedni: number[] = [];
        for (const v of wzdluz) {
          const [y, z] = [a.y + dy * v, a.z + dz * v];
          const od = lewy(i, y, z);
          const do_ = Math.max(prawy(i, y, z), od);
          const wiersz = podzial(N).map((u) => {
            const x = od + (do_ - od) * u;
            const o = odprysk(x, y, z);
            return o ? wierzcholek(s, ...o, [0, -0.7, 0.7 * Math.sign(z)], i, true) : wierzcholek(s, x, y, z, normalna, i, false);
          });
          if (poprzedni.length > 0) for (let q = 0; q < N; q++) s.indeksy.push(element(poprzedni, q), element(poprzedni, q + 1), element(wiersz, q + 1), element(poprzedni, q), element(wiersz, q + 1), element(wiersz, q));
          poprzedni = wiersz;
        }
      });
    }
    for (const q of model.geometria.kawalki) {
      const [y0, y1] = [q.y0 * MM, q.y1 * MM];
      const wPoprzek = (y: number, v: number) => {
        const w = (y - y0) / (y1 - y0);
        const [od, do_] = [q.dol.od + (q.gora.od - q.dol.od) * w, q.dol.do + (q.gora.do - q.dol.do) * w];
        return (od + (do_ - od) * v) * MM;
      };
      for (const strona of [-1, 1] as const) {
        const nr = strona === -1 ? c.lewe : c.prawe;
        const f = strona === -1 ? lewy : prawy;
        const pekniete = nr !== null && wymagane(p.pekniecia[nr], 'pęknięcie').t !== null;
        const [ny, nz] = pekniete ? [poziomy(y0, y1, Math.max(8, Math.round((44 * (y1 - y0)) / h))), podzial(26)] : [[y0, y1], [0, 1]];
        const e = 0.004 * h;
        const wiersze = ny.map((y) => nz.map((v) => {
          const z = wPoprzek(y, v);
          let [gy, gz] = [0, 0];
          if (pekniete) {
            const nachylenie = (roznica: number) => Math.max(-4, Math.min(4, roznica / (2 * e)));
            gy = nachylenie(f(i, Math.min(y + e, y1), z) - f(i, Math.max(y - e, y0), z));
            gz = nachylenie(f(i, y, Math.min(z + e, wPoprzek(y, 1))) - f(i, y, Math.max(z - e, wPoprzek(y, 0))));
          }
          const dl = Math.hypot(1, gy, gz);
          return wierzcholek(s, f(i, y, z), y, z, [strona / dl, (-strona * gy) / dl, (-strona * gz) / dl], i, pekniete);
        }));
        for (let a = 0; a + 1 < wiersze.length; a++) {
          for (let d = 0; d + 1 < nz.length; d++) {
            const [p0, p1, p2, p3] = [wymagane(wiersze[a]?.[d], 'wiersz siatki'), wymagane(wiersze[a]?.[d + 1], 'wiersz siatki'), wymagane(wiersze[a + 1]?.[d + 1], 'wiersz siatki'), wymagane(wiersze[a + 1]?.[d], 'wiersz siatki')];
            if (strona === 1) s.indeksy.push(p0, p2, p1, p0, p3, p2);
            else s.indeksy.push(p0, p1, p2, p0, p2, p3);
          }
        }
      }
    }
  });
  return s;
}

/** Krawędzie belki i zarys każdego pęknięcia. Pary punktów, bez indeksów. */
function siatkaKrawedzi(model: Model, p: PrzebiegZniszczenia, { lewy, prawy, odprysk }: Ciecia): Siatka {
  const s: Siatka<'position' | 'aCzesc'> = { atrybuty: { position: { skladowe: 3, dane: [] }, aCzesc: { skladowe: 1, dane: [] } }, indeksy: [] };
  const odcinek = (a: readonly [number, number, number], b: readonly [number, number, number], czesc: number) => {
    s.atrybuty.position.dane.push(...a, ...b);
    s.atrybuty.aCzesc.dane.push(czesc, czesc);
  };
  const kontury = konturyBetonu(model);
  p.czesci.forEach((c, i) => {
    for (const { y, z } of kontury.flat()) {
      const [a, b] = [lewy(i, y, z), prawy(i, y, z)];
      for (let k = 0; k < 48 && b > a; k++) {
        const [x0, x1] = [a + ((b - a) * k) / 48, a + ((b - a) * (k + 1)) / 48];
        // Tam, gdzie odpada naroże, krawędzi zaraz nie będzie. Kreska zostałaby w powietrzu.
        if (!odprysk(x0, y, z) && !odprysk(x1, y, z)) odcinek([x0, y, z], [x1, y, z], i);
      }
    }
    for (const [nr, f] of [[c.lewe, lewy], [c.prawe, prawy]] as const) {
      if (nr !== null && wymagane(p.pekniecia[nr], 'pęknięcie').t === null) continue;
      for (const kontur of kontury) kontur.forEach((a, k) => {
        const b = wymagane(kontur[(k + 1) % kontur.length], 'punkt konturu');
        const ile = nr === null ? 1 : 36;
        const punkt = (v: number): [number, number, number] => {
          const [y, z] = [a.y + (b.y - a.y) * v, a.z + (b.z - a.z) * v];
          return [f(i, y, z), y, z];
        };
        for (let m = 0; m < ile; m++) odcinek(punkt(m / ile), punkt((m + 1) / ile), i);
      });
    }
  });
  return s;
}

/**
 * Wstęga wzdłuż rysy, która niszczy belkę. Biegnie tylko tam, gdzie obie części się stykają: zgniot ma własne kawałki,
 * a w belce z nadmiarem prętów rysa pod nim jest wąska (W9), więc nie wolno jej pogrubić.
 */
function siatkaPekniecia(model: Model, p: PrzebiegZniszczenia, { lewy, prawy }: Ciecia): Siatka {
  const s: Siatka<'position' | 'aCzesc' | 'aObok' | 'aWstega'> = {
    atrybuty: { position: { skladowe: 3, dane: [] }, aCzesc: { skladowe: 1, dane: [] }, aObok: { skladowe: 1, dane: [] }, aWstega: { skladowe: 4, dane: [] } }, indeksy: [],
  };
  if (p.mechanizm === 'wykruszenie') return s;
  const { position, aCzesc, aObok, aWstega } = s.atrybuty;
  p.czesci.forEach((c, i) => {
    // Ostatnia część mogła oderwać się od ściany, a po drugiej stronie takiego pęknięcia nie ma już belki.
    if (c.prawe === null || i === p.czesci.length - 1 || wymagane(p.pekniecia[c.prawe], 'pęknięcie').t === null) return;
    const styk = (y: number, z: number): [number, number, number] | null => {
      const x = prawy(i, y, z);
      return Math.abs(x - lewy(i + 1, y, z)) < 1e-6 ? [x, y, z] : null;
    };
    for (const kontur of konturyBetonu(model)) kontur.forEach((a, k) => {
      const b = wymagane(kontur[(k + 1) % kontur.length], 'punkt konturu');
      const punkty = podzial(36).map((v) => styk(a.y + (b.y - a.y) * v, a.z + (b.z - a.z) * v));
      for (const [czesc, obok] of [[i, i + 1], [i + 1, i]] as const) {
        punkty.forEach((q, m) => {
          if (!q) return;
          const [od, do_] = [punkty[m - 1] ?? q, punkty[m + 1] ?? q];
          const kierunek = [0, 1, 2].map((n) => element(do_, n) - element(od, n));
          const dl = Math.max(Math.hypot(...kierunek), 1e-9);
          for (const bok of [-1, 1]) {
            position.dane.push(...q);
            aCzesc.dane.push(czesc);
            aObok.dane.push(obok);
            aWstega.dane.push(...kierunek.map((v) => v / dl), bok);
          }
          const w = aCzesc.dane.length;
          if (punkty[m - 1]) s.indeksy.push(w - 4, w - 3, w - 1, w - 4, w - 1, w - 2);
        });
      }
    });
  });
  return s;
}

type Zaczep = readonly [x: number, y: number, z: number, czesc: number];

/** Rura między dwoma zaczepami. Gdy należą do różnych części, składa się z dwóch połówek, bo pręt może się tam zerwać. */
function rura(s: SiatkaStali, a: Zaczep, b: Zaczep, styczna: readonly number[], srednica: number, pierscieni: number, obwod: number, chwile: readonly [number, number, number], dl: number): void {
  const { aOd, aDo, aOs, aChwile, aStyczna, position } = s.atrybuty;
  const dwie = a[3] !== b[3];
  const miejsca = dwie
    ? [...podzial(pierscieni).map((v) => v * 0.5 - (v === 1 ? 1e-5 : 0)), ...podzial(pierscieni).map((v) => 0.5 + v * 0.5 + (v === 0 ? 1e-5 : 0))] : podzial(pierscieni);
  let poprzedni = -1;
  miejsca.forEach((v, k) => {
    const w = aOs.dane.length / 4;
    for (let m = 0; m <= obwod; m++) {
      position.dane.push(0, 0, 0);
      aOd.dane.push(...a);
      aDo.dane.push(...b);
      aOs.dane.push(v, (2 * Math.PI * m) / obwod, srednica / 2, srednica);
      aChwile.dane.push(...chwile, dl);
      aStyczna.dane.push(...styczna);
    }
    if (poprzedni >= 0 && !(dwie && k === pierscieni + 1)) {
      for (let m = 0; m < obwod; m++) s.indeksy.push(poprzedni + m, w + m + 1, poprzedni + m + 1, poprzedni + m, w + m, w + m + 1);
    }
    poprzedni = w;
  });
}

function siatkaPretow(model: Model, p: PrzebiegZniszczenia, { prawy }: Ciecia): Siatka {
  const s = nowaStali();
  const h = model.geometria.h * MM;
  const poPrzegubowych = model.projekt.belka.podpory.filter(oparta);
  model.prety.forEach((grupa, g) => {
    const { odX, doX } = wymagane(model.projekt.zbrojenie.prety[g], 'pręt');
    for (const pret of grupa) {
      const [y, z, srednica] = [pret.y * MM, pret.z * MM, pret.srednica * MM];
      let x = odX;
      p.czesci.forEach((c, i) => {
        const q = c.prawe === null ? null : wymagane(p.pekniecia[c.prawe], 'pęknięcie');
        const wRysie = q && q.t !== null ? (q.prety.find((w) => w.grupa === g && w.nr === pret.nr) ?? null) : null;
        // W przegubie pręt jest przecięty i kończy się tam, gdzie beton, a dalej biegnie następny.
        if (c.lewe === null) x = Math.max(x, Math.min(c.odBetonu, doX));
        const koniec = q === null ? Math.min(doX, c.doBetonu) : Math.min(doX, wRysie ? Math.max(wRysie.x - wRysie.wolny[0], c.odX + 0.02) : prawy(i, y, z));
        if (koniec > x) rura(s, [x, y, z, i], [koniec, y, z, i], [1, 0, 0], srednica, Math.max(2, Math.ceil((koniec - x) / (0.15 * h))), 12, [NIGDY, NIGDY, 0], koniec - x);
        if (!q || !wRysie || i + 1 >= p.czesci.length) {
          x = Math.max(x, koniec);
          return;
        }
        const nastepna = wymagane(p.czesci[i + 1], 'część belki');
        const b = Math.min(wRysie.x + wRysie.wolny[1], nastepna.doX - 0.02, doX);
        let [od, do_]: [Zaczep, Zaczep] = [[koniec, y, z, i], [b, y, z, i + 1]];
        let chwile: [number, number, number] = [wRysie.tZerwania ?? NIGDY, wRysie.tWysuniecia ?? NIGDY, wRysie.wysuniety === 'lewy' ? -1 : 1];
        if (wRysie.wysuniety && wRysie.tZerwania === null && y < h / 2) {
          // Dolny pręt, który wyszedł z jednej części, leży na podporze, jeśli ma ją pod sobą.
          const lewo = wRysie.wysuniety === 'lewy';
          const podpora = poPrzegubowych.find((v) => (lewo ? v.x < q.x && v.x >= c.odX - 1e-6 : v.x > q.x && v.x <= nastepna.doX + 1e-6));
          if (podpora) {
            const lico = podpora.x + (lewo ? 1 : -1) * Math.max(oparcieWModelu(model, podpora).doOsiTeoretycznej_m, 0.06 * h);
            if (lewo) od = [lico, srednica / 2 + 0.004, z, -1];
            else do_ = [lico, srednica / 2 + 0.004, z, -1];
            chwile = [NIGDY, NIGDY, 0];
          }
        }
        rura(s, od, do_, [1, 0, 0], srednica, 14, 12, chwile, Math.max(do_[0] - od[0], 0.02));
        x = do_[3] === -1 ? do_[0] : b;
      });
    }
  });
  return s;
}

/** Strzemiona to pętle z krótkich odcinków. Odcinek, którego końce leżą w różnych częściach, rozciąga się i w końcu pęka. */
function siatkaStrzemion(model: Model, p: PrzebiegZniszczenia, { czescW }: Ciecia): Siatka {
  const s = nowaStali();
  const h = model.geometria.h * MM;
  const polek = zbrojeniePolek(model);
  const typy = [...typyStrzemion(model).map((t) => ({ ...t, osie: osieStrzemienia(model, t.srednica, t.ramiona) })), ...(polek ? [polek] : [])];
  for (const { x: miejsca, osie, srednica } of typy) {
    for (const x of miejsca.filter((v) => !p.polaczenia.some((g) => v > g.od && v < g.do))) for (const os of osie) for (let k = 0; k + 1 < os.length; k++) {
      const [a, b] = [wymagane(os[k], 'punkt osi'), wymagane(os[k + 1], 'punkt osi')];
      const ile = Math.max(1, Math.ceil(Math.hypot(b.y - a.y, b.z - a.z) / (0.14 * h)));
      const punkt = (v: number) => ({ x: x + a.dx + (b.dx - a.dx) * v, y: a.y + (b.y - a.y) * v, z: a.z + (b.z - a.z) * v });
      for (let m = 0; m < ile; m++) {
        const [q, r] = [punkt(m / ile), punkt((m + 1) / ile)];
        const [ca, cb] = [czescW(q.x, q.y, q.z), czescW(r.x, r.y, r.z)];
        const dl = Math.max(Math.hypot(r.x - q.x, r.y - q.y, r.z - q.z), 1e-6);
        const nr = ca === cb ? null : wymagane(p.czesci[Math.max(ca, cb)], 'część belki').lewe;
        const najblizsze = nr === null ? null : wymagane(p.pekniecia[nr], 'pęknięcie').strzemiona.toSorted((v, w) => Math.abs(v.x - x) - Math.abs(w.x - x))[0];
        rura(
          s, [q.x, q.y, q.z, ca], [r.x, r.y, r.z, cb], [(r.x - q.x) / dl, (r.y - q.y) / dl, (r.z - q.z) / dl], srednica * MM,
          ca === cb ? 1 : 6, 7, [najblizsze?.tZerwania ?? NIGDY, NIGDY, 0], dl,
        );
      }
    }
  }
  return s;
}

/** Kawałek, który jest odłamanym narożem. Ma przekrój trójkąta, bo beton pęka na skos od lica do lica. */
const toNaroze = (o: Odlamek, p: PrzebiegZniszczenia): boolean => !o.okruch && p.pekniecia.some(({ odprysk: q }) => q !== null
  && Math.abs((q.bok > 0 ? o.doZ : -o.odZ) - q.doZ) < 1e-6 && Math.abs(o.doZ - o.odZ - q.bokZ) < 1e-6 && o.obrys.some((v) => Math.abs(v[1] - q.y) < 1e-6));

/** Wypukła bryła kawałka. Ściany, które były licem belki, są gładkie, a pozostałe to przełom. */
function siatkaOdlamka(model: Model, p: PrzebiegZniszczenia, o: Odlamek, nr: number): Siatka {
  const s = nowaBetonu();
  const h = model.geometria.h * MM;
  const ziarno = model.projekt.materialy.kruszywo * MM;
  const n = o.obrys.length;
  const [sx, sy] = [o.obrys.reduce((q, v) => q + v[0], 0) / n, o.obrys.reduce((q, v) => q + v[1], 0) / n];
  const przyKrawedzi = (y: number) => y < 1e-6 || y > h - 1e-6;
  // Przełom belki jest nierówny, a obrys kawałka prosty, więc kawałek sięga trochę w głąb belki. Inaczej przed odpadnięciem widać by było szew.
  const zapas = nierownoscPrzelomu(h, ziarno);
  const szersze = o.okruch ? o.obrys : o.obrys.map(([x, y]): [number, number] => {
    const dl = Math.max(Math.hypot(x - sx, y - sy), 1e-6);
    return [x + ((x - sx) / dl) * zapas, przyKrawedzi(y) ? y : y + ((y - sy) / dl) * zapas];
  });
  const pole = o.obrys.reduce((q, [x, y], k) => { const [x2, y2] = wymagane(o.obrys[(k + 1) % n], 'naroże obrysu'); return q + x * y2 - x2 * y; }, 0);
  const obrys = pole > 0 ? szersze : szersze.toReversed();
  const lica = odcinkiBetonu(model, sy).flatMap((q) => [q.od, q.do]);
  const naLicu = (z: number) => lica.some((q) => Math.abs(z - q) < 1e-3);
  /** Tuż przed licem belki, żeby obie powierzchnie nie walczyły o ten sam piksel. */
  const PRZED_LICEM = 4e-4;
  const drgnij = (v: number, k: number) => (losowa(nr, k, 5) - 0.5) * v;
  const skosne = toNaroze(o, p);
  const naroze = (k: number, wZ: number): [number, number, number] => {
    const [x, y] = wymagane(obrys[k], 'naroże obrysu');
    // Róg w głębi belki leży na skosie, tuż przy licu.
    const [lico, glab] = naLicu(o.doZ) ? [o.doZ, o.odZ] : [o.odZ, o.doZ];
    const z = skosne && wZ === glab && !przyKrawedzi(y) ? lico + 0.12 * (glab - lico) : wZ;
    const gladkie = naLicu(z);
    return [
      x + (gladkie ? 0 : drgnij(0.012, k)), y + (y > h - 1e-6 ? PRZED_LICEM : y < 1e-6 ? -PRZED_LICEM : 0),
      z + (gladkie ? (z === o.doZ ? PRZED_LICEM : -PRZED_LICEM) : drgnij(0.03 * h, k + 9)),
    ];
  };
  const trojkat = (a: readonly number[], b: readonly number[], c: readonly number[], przelom: boolean) => {
    const [u, v] = [[0, 1, 2].map((i) => element(b, i) - element(a, i)), [0, 1, 2].map((i) => element(c, i) - element(a, i))];
    const w = [element(u, 1) * element(v, 2) - element(u, 2) * element(v, 1), element(u, 2) * element(v, 0) - element(u, 0) * element(v, 2), element(u, 0) * element(v, 1) - element(u, 1) * element(v, 0)];
    const dl = Math.max(Math.hypot(...w), 1e-12);
    for (const q of [a, b, c]) s.indeksy.push(wierzcholek(s, element(q, 0), element(q, 1), element(q, 2), w.map((e) => e / dl), o.czesc, przelom));
  };
  for (let k = 1; k + 1 < n; k++) {
    trojkat(naroze(0, o.doZ), naroze(k, o.doZ), naroze(k + 1, o.doZ), !naLicu(o.doZ) || o.okruch);
    trojkat(naroze(0, o.odZ), naroze(k + 1, o.odZ), naroze(k, o.odZ), !naLicu(o.odZ) || o.okruch);
  }
  for (let k = 0; k < n; k++) {
    const m = (k + 1) % n;
    const [y1, y2] = [wymagane(obrys[k], 'naroże obrysu')[1], wymagane(obrys[m], 'naroże obrysu')[1]];
    const przelom = o.okruch || !((y1 < 1e-6 && y2 < 1e-6) || (y1 > h - 1e-6 && y2 > h - 1e-6));
    trojkat(naroze(k, o.odZ), naroze(m, o.odZ), naroze(m, o.doZ), przelom);
    trojkat(naroze(k, o.odZ), naroze(m, o.doZ), naroze(k, o.doZ), przelom);
  }
  return s;
}

/** Siatka w tablicach, które przechodzą między wątkami i na kartę graficzną bez kopiowania. */
export interface GotowaSiatka {
  atrybuty: Record<string, { skladowe: number; dane: Float32Array<ArrayBuffer> }>;
  /** Puste, gdy siatka składa się z par punktów. */
  indeksy: Uint32Array<ArrayBuffer>;
}

export interface SiatkiRozpadu {
  beton: GotowaSiatka;
  prety: GotowaSiatka;
  strzemiona: GotowaSiatka;
  krawedzie: GotowaSiatka;
  pekniecie: GotowaSiatka;
  /** W kolejności `przebieg.odlamki`. */
  odlamki: GotowaSiatka[];
}

const spakuj = ({ atrybuty, indeksy }: Siatka): GotowaSiatka => ({
  atrybuty: Object.fromEntries(Object.entries(atrybuty).map(([nazwa, { skladowe, dane }]) => [nazwa, { skladowe, dane: Float32Array.from(dane) }])),
  indeksy: Uint32Array.from(indeksy),
});

/** Cała pęknięta belka. Na wolnym procesorze trwa to ponad 0,1 s, więc liczy ją ten sam wątek co ruch, zanim film się zacznie. */
export function siatkiRozpadu(model: Model, p: PrzebiegZniszczenia): SiatkiRozpadu {
  const c = ciecia(model, p);
  return {
    beton: spakuj(siatkaBetonu(model, p, c)), prety: spakuj(siatkaPretow(model, p, c)), strzemiona: spakuj(siatkaStrzemion(model, p, c)),
    krawedzie: spakuj(siatkaKrawedzi(model, p, c)), pekniecie: spakuj(siatkaPekniecia(model, p, c)), odlamki: p.odlamki.map((o, nr) => spakuj(siatkaOdlamka(model, p, o, nr))),
  };
}

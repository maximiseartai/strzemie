/**
 * Rysy na czterech ścianach belki zginanej w dwóch płaszczyznach albo rozciąganej. Wzory 7.3.4 zostają bez zmian. Przyjęcia własne:
 * - strefę rozciąganą mierzymy prostopadle do osi obojętnej, a naprężenie bierzemy z najbardziej rozciąganego pręta przy danej ścianie,
 * - ściana liczy się w pełni, gdy odkształcenia rosną głównie w jej stronę. Druga, sąsiednia, liczy się w takiej części, w jakiej rosną
 *   w jej stronę. Dlatego rysa na boku pojawia się stopniowo, gdy belka zaczyna się wyginać w bok, a przy samym zginaniu w pionie jej nie ma.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Krok } from '../wyniki.ts';
import { geometriaRys, ROZSTAW_MAX_DO_SREDNIEGO, szerokoscRysy, type GeometriaRys, type Rysa } from './rysy.ts';
import type { PrzekrojUzytkowy, StanUkosny } from './przekroj-ukosny.ts';
import { tex } from '../zapis.ts';

export const SCIANY = ['dol', 'gora', 'przod', 'tyl'] as const;
export type Sciana = (typeof SCIANY)[number];

export type GeometriaScian = Record<Sciana, GeometriaRys>;

/** Ściana boczna widziana tak, jakby belka leżała na boku: wysokością jest szerokość przekroju, a szerokością jego wysokość. */
function geometriaBoku(model: Model, sekcja: Sekcja, strona: 'przod' | 'tyl'): GeometriaRys {
  const { geometria: g } = model;
  const { od, do: dokad } = g.szerokoscCalkowita;
  const znak = strona === 'przod' ? 1 : -1;
  const odSciany = (z: number) => (strona === 'przod' ? dokad - z : z - od);
  const b = dokad - od;
  const prety = sekcja.prety.map((p) => ({ ...p, y: odSciany(p.z), wysokosc: p.y }));
  const poRozciaganej = prety.filter((p) => p.z * znak > 1e-6);
  const As = poRozciaganej.reduce((s, p) => s + p.As, 0);
  const warstwy = [...new Set(prety.map((p) => Math.round(p.y * 1e6) / 1e6))].sort((a, c) => a - c).map((y) => {
    const zebrane = prety.filter((p) => p.y <= y + 1e-5);
    const wysokosci = zebrane.map((p) => p.wysokosc).sort((a, c) => a - c);
    const suma = (f: (p: (typeof zebrane)[number]) => number) => zebrane.reduce((s, p) => s + f(p), 0);
    return {
      y, As: suma((p) => p.As), fi: suma((p) => p.srednica ** 2) / suma((p) => p.srednica),
      c: Math.min(...zebrane.map((p) => p.y - p.srednica / 2)),
      odstep: wysokosci.length === 1 ? g.h : Math.max(...wysokosci.slice(1).map((v, i) => v - wysokosci[i]!)),
      szerokosc: wysokosci.at(-1)! - wysokosci[0]!,
    };
  });
  return {
    przekroj: { h: b, pasma: pasmaBoczne(model, odSciany, b), prety },
    d: As > 0 ? b - poRozciaganej.reduce((s, p) => s + p.As * p.y, 0) / As : 0,
    warstwy, zebrowane: model.stal.zebrowana, fctm: model.beton.fctm, Es: model.stal.Es, alfaE: model.stal.Es / model.beton.Ecm,
  };
}

/** Wysokość betonu w pasach równoległych do ściany bocznej. */
function pasmaBoczne({ geometria: { kawalki } }: Model, odSciany: (z: number) => number, b: number): { y0: number; y1: number; b: number }[] {
  const granice = [...new Set(kawalki.flatMap((k) => [k.dol.od, k.dol.do, k.gora.od, k.gora.do]).map((z) => Math.min(b, Math.max(0, odSciany(z)))))].sort((x, y) => x - y);
  return granice.slice(1).map((y1, i) => {
    const y0 = granice[i]!;
    const srodek = (y0 + y1) / 2;
    const wysokosc = kawalki.reduce((s, k) => {
      const wewnatrz = (o: { od: number; do: number }) => {
        const [p, q] = [odSciany(o.od), odSciany(o.do)];
        return Math.min(p, q) < srodek && srodek < Math.max(p, q);
      };
      // Pochyły bok trapezu bierzemy w połowie, bo średnio tyle betonu leży w tym pasie.
      return s + (k.y1 - k.y0) * ((Number(wewnatrz(k.dol)) + Number(wewnatrz(k.gora))) / 2);
    }, 0);
    return { y0, y1, b: wysokosc };
  });
}

export const geometriaScian = (model: Model, sekcja: Sekcja): GeometriaScian => ({
  dol: geometriaRys(model, sekcja, 'dol'), gora: geometriaRys(model, sekcja, 'gora'),
  przod: geometriaBoku(model, sekcja, 'przod'), tyl: geometriaBoku(model, sekcja, 'tyl'),
});

export interface RysyScian {
  w: Record<Sciana, number>;
  /** Ściana z najszerszą rysą i średni rozstaw rys na niej, mm. */
  najgorsza: Sciana;
  rozstaw: number;
  /** Jak w `Rysa`, dla najgorszej ściany. */
  bezPretow?: Rysa['bezPretow'];
}

export function rysyScian(model: Model, g: GeometriaScian, q: PrzekrojUzytkowy, s: StanUkosny, kt: number, tylko?: Sciana, slad?: Krok[]): RysyScian {
  const { yc, zc, h, szerokoscCalkowita: { od, do: dokad } } = model.geometria;
  const eps = (y: number, z: number) => s.e0 + s.ky * (y - yc) + s.kz * (z - zc);
  const { wierzcholki: w } = q.p;
  let [epsMax, epsMin] = [-Infinity, Infinity];
  for (let i = 0; i < w.length; i += 2) {
    const e = s.e0 + s.ky * w[i]! + s.kz * w[i + 1]!;
    epsMax = Math.max(epsMax, e);
    epsMin = Math.min(epsMin, e);
  }
  const wynik: RysyScian = { w: { dol: 0, gora: 0, przod: 0, tyl: 0 }, najgorsza: 'dol', rozstaw: 0 };
  if (epsMax <= 0) return wynik;
  const k = Math.hypot(s.ky, s.kz);
  const glowna = Math.max(Math.abs(s.ky), Math.abs(s.kz));
  /** Jaka część rozciągania jest wspólna dla całego przekroju. Przy zginaniu zero, przy czystym rozciąganiu jeden. */
  const osiowo = Math.max(0, epsMin) / epsMax;
  const strefa = k > 0 ? epsMax / k : Infinity;
  const przyrost = { dol: -s.ky, gora: s.ky, przod: s.kz, tyl: -s.kz };
  for (const f of tylko ? [tylko] : SCIANY) {
    const waga = Math.max(osiowo, glowna > 0 ? Math.max(0, przyrost[f]) / glowna : 1);
    if (waga === 0 || g[f].warstwy.length === 0) continue;
    const pionowa = f === 'przod' || f === 'tyl';
    const wymiar = g[f].przekroj.h;
    const krawedz = { dol: 0, gora: h, przod: dokad, tyl: od }[f];
    const polozenie = (d: number) => (pionowa ? krawedz + (f === 'przod' ? -d : d) : krawedz + (f === 'gora' ? -d : d));
    // Największe wydłużenie na danej głębokości pod ścianą: przy samej ścianie w jej narożach, dalej w prętach, które tam leżą.
    const odksztalcenie = (d: number) => {
      const poziom = polozenie(d);
      const wPretach = q.p.prety.filter((p) => Math.abs((pionowa ? p.z + zc : p.y + yc) - poziom) < 1e-4).map((p) => s.e0 + s.ky * p.y + s.kz * p.z);
      if (d > 0 && wPretach.length > 0) return Math.max(...wPretach);
      return Math.max(...(pionowa ? [eps(0, poziom), eps(h, poziom)] : [eps(poziom, od), eps(poziom, dokad)]));
    };
    const r = szerokoscRysy(g[f], Math.min(strefa, wymiar), odksztalcenie, kt, slad, (1 + osiowo) / 2);
    wynik.w[f] = waga * r.w;
    if (slad && waga < 1) {
      slad.push({
        symbol: 'w', punkt: 'przyjęcie własne', jednostka: 'mm', wynik: wynik.w[f],
        opis: `Odkształcenia rosną tylko częściowo w stronę tej ściany, więc liczymy ${Math.round(waga * 100)}% szerokości.`,
        wzor: String.raw`w = w_k \cdot \frac{\kappa_{f}}{\kappa_{max}}`, podstawienie: tex(waga, 3),
      });
    }
    if (wynik.w[f] > wynik.w[wynik.najgorsza] || wynik.rozstaw === 0) {
      [wynik.najgorsza, wynik.rozstaw] = [f, r.srMax / ROZSTAW_MAX_DO_SREDNIEGO];
      if (r.bezPretow) wynik.bezPretow = r.bezPretow;
      else delete wynik.bezPretow;
    }
  }
  return wynik;
}

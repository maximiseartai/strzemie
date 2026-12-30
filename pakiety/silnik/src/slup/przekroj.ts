/** Przekrój słupa: beton, pręty na obwodzie i materiały w postaci, którą biorą obliczenia nośności. mm, MPa. */
import { geometriaPrzekroju } from '../przekroj/geometria.ts';
import { poleKola } from '../przekroj/prety.ts';
import { betonUkosny, type MaterialyGraniczne, type PrzekrojUkosny } from '../przekroj/ukosnie.ts';
import { wspolczynnikiMaterialow } from '../sgn/sytuacje.ts';
import type { Sytuacja } from '../wyniki.ts';
import type { DaneSlupa, PrzekrojSlupa, ZbrojenieSlupa } from './dane.ts';

export interface PretSlupa {
  /** Od spodu i od osi, tak jak w belce. */
  y: number;
  z: number;
  srednica: number;
  As: number;
  bok: 'dol' | 'gora' | 'przod' | 'tyl' | 'okrag';
  narozny: boolean;
}

export interface GeometriaSlupa {
  /** Wymiary, na których słup zgina się w pionie i w bok. */
  h: number;
  b: number;
  A: number;
  I: number;
  Ibok: number;
  /** Obwód, przez który beton wysycha. */
  u: number;
  prety: PretSlupa[];
  As: number;
  /** Beton i pręty względem środka ciężkości. */
  ukosny: PrzekrojUkosny;
  /** Czy pręty są takie same po obu stronach: osobno przy zginaniu w pionie i w bok. */
  symetria: { pion: boolean; bok: boolean };
}

/** Boki wielokąta, który zastępuje koło. Ma to samo pole, a promień różni się o 0,04%. */
const BOKI_KOLA = 96;

export function betonSlupa(p: PrzekrojSlupa): Pick<GeometriaSlupa, 'h' | 'b' | 'A' | 'I' | 'Ibok' | 'u'> & { ukosny: Omit<PrzekrojUkosny, 'prety'> } {
  if (p.ksztalt === 'prostokat') {
    const g = geometriaPrzekroju(p);
    return { h: p.h, b: p.b, A: g.A, I: g.I, Ibok: g.Ibok, u: g.u, ukosny: betonUkosny(g) };
  }
  const D = p.srednica;
  const [A, I] = [poleKola(D), (Math.PI * D ** 4) / 64];
  const kat = (2 * Math.PI) / BOKI_KOLA;
  const R = Math.sqrt((2 * A) / (BOKI_KOLA * Math.sin(kat)));
  const punkty = Array.from({ length: BOKI_KOLA }, (_, i): [number, number] => [R * Math.sin((i + 0.5) * kat), R * Math.cos((i + 0.5) * kat)]);
  return {
    h: D, b: D, A, I, Ibok: I, u: Math.PI * D,
    ukosny: { krawedzie: Float64Array.from(punkty.flatMap((q, i) => [...q, ...punkty[(i + 1) % BOKI_KOLA]!])), wierzcholki: Float64Array.from(punkty.flat()), A, I, Ibok: I, D: 0 },
  };
}

/** Pręty w betonie. Gdy otulina nie zostawia im miejsca, stoją przy osi, a mówi o tym warunek odstępów. */
export function pretySlupa(p: PrzekrojSlupa, { otulina, prety, strzemiona }: ZbrojenieSlupa): PretSlupa[] {
  const odKrawedzi = (srednica: number, wymiar: number): number => Math.min(otulina + strzemiona.srednica + srednica / 2, wymiar / 2);
  const pret = (y: number, z: number, srednica: number, bok: PretSlupa['bok'], narozny = false): PretSlupa => ({ y, z, srednica, As: poleKola(srednica), bok, narozny });
  const [h, b] = p.ksztalt === 'kolo' ? [p.srednica, p.srednica] : [p.h, p.b];
  if (prety.uklad === 'okrag') {
    const r = Math.min(h, b) / 2 - odKrawedzi(prety.srednica, Math.min(h, b));
    return Array.from({ length: prety.liczba }, (_, i) => {
      const kat = (2 * Math.PI * i) / prety.liczba;
      return pret(h / 2 - r * Math.cos(kat), r * Math.sin(kat), prety.srednica, 'okrag');
    });
  }
  const rzad = (bok: 'dol' | 'gora'): PretSlupa[] => {
    const { liczba, srednica } = prety[bok];
    const a = odKrawedzi(srednica, h);
    const zMax = b / 2 - odKrawedzi(srednica, b);
    return Array.from({ length: liczba }, (_, i) => pret(bok === 'dol' ? a : h - a, -zMax + (2 * zMax * i) / (liczba - 1), srednica, bok, i === 0 || i === liczba - 1));
  };
  const [dol, gora] = [rzad('dol'), rzad('gora')];
  const [y0, y1] = [dol[0]!.y, gora[0]!.y];
  const naBoku = (bok: 'przod' | 'tyl'): PretSlupa[] => {
    const { liczba, srednica } = prety[bok];
    const zs = b / 2 - odKrawedzi(srednica, b);
    return Array.from({ length: liczba }, (_, i) => pret(y0 + ((y1 - y0) * (i + 1)) / (liczba + 1), bok === 'przod' ? zs : -zs, srednica, bok));
  };
  return [...dol, ...gora, ...naBoku('przod'), ...naBoku('tyl')];
}

export function geometriaSlupa({ przekroj, zbrojenie }: Pick<DaneSlupa, 'przekroj' | 'zbrojenie'>): GeometriaSlupa {
  const beton = betonSlupa(przekroj);
  const prety = pretySlupa(przekroj, zbrojenie);
  const ukosne = prety.map((q) => ({ y: q.y - beton.h / 2, z: q.z, As: q.As, trzymany: true }));
  const lustro = (y: 1 | -1, z: 1 | -1): boolean => ukosne.every((q) => ukosne.some((r) => Math.abs(r.y - y * q.y) < 1e-6 && Math.abs(r.z - z * q.z) < 1e-6 && r.As === q.As));
  return { ...beton, prety, As: prety.reduce((s, q) => s + q.As, 0), ukosny: { ...beton.ukosny, prety: ukosne }, symetria: { pion: lustro(-1, 1), bok: lustro(1, -1) } };
}

export const materialySlupa = ({ beton, stal, parametry }: Pick<DaneSlupa, 'beton' | 'stal' | 'parametry'>, sytuacja: Sytuacja): MaterialyGraniczne => {
  const { gammaC, gammaS } = wspolczynnikiMaterialow(parametry, sytuacja);
  return { fcd: (parametry.alfaCC * beton.fck) / gammaC, epsC2: beton.epsC2, epsCu2: beton.epsCu2, n: beton.n, fyd: stal.fyk / gammaS, Es: stal.Es };
};

import { osiePreta, wiersz } from '@strzemie/uklady';
import type { WynikZestawu } from '@strzemie/silnik';
import { rownolegle, trojkatyPudla, type Czesc, type OgladaneRownolegle } from '../kamera/rownolegla.ts';
import { rzut, type Px } from '../kamera/rzut.ts';
import { poleTekstu, type PoleTekstu } from '../ui/etykiety.ts';
import { gabaryt, konce, pret, wWezle, type Punkt } from '@strzemie/edycja/uklad';
import type { OpisBryly, Sasiad } from './bryla.ts';
import { ksztalt, naObrazie, powiekszenie } from './ksztalt.ts';
import { wysokoscSlupa } from '@strzemie/edycja/slup';
import { miedzyTrzema, wytezenieNaWysokosci, type PoliczonySlup } from './wynik.ts';

export const SILA = { dlugosc: 74, luz: 6 } as const;

export const NAD_LEGENDA_PX = 48;

export const PODPIS_W_PODSTAWIE = { obok: 14, nizej: 5 } as const;

const NAJDLUZSZY_MIMOSROD = 'e 000\u202fmm';

const NAJDALEJ_OD_OSI_M = 1.5;

export const punkt = ({ 0: x, 1: y, 2: z }: ArrayLike<number>): Punkt => ({ x: x!, y: y!, z: z! });

export function opis(w: PoliczonySlup, z: WynikZestawu, nr: number, k: number, kolory: boolean, sam: boolean): OpisBryly & { mimosrody: [dol: Punkt, gora: Punkt] | null } {
  const { u, e, s } = w;
  const pierwszy = pret(u, e.prety[0]!);
  const [A] = konce(u, pierwszy);
  const { osie } = osiePreta(...konce(u, pierwszy), pierwszy.obrot);
  const L = wysokoscSlupa(u, e);
  const [ex, ey, ez] = [wiersz(osie, 0), wiersz(osie, 1), wiersz(osie, 2)];
  const kszt = ksztalt(s, nr);
  const trzy = wytezenieNaWysokosci(z, s.dlugosci);
  const swoje = new Set(e.prety);
  const ostatni = konce(u, pret(u, e.prety.at(-1)!))[1];

  const sasiedzi = [A, ostatni].flatMap((wezel): Sasiad[] => wWezle(u, wezel.id).filter((p) => !swoje.has(p.id)).map((p) => {
    const [a, b] = konce(u, p);
    const dalej = a.id === wezel.id ? b : a;
    const d = Math.hypot(dalej.x - wezel.x, dalej.y - wezel.y, dalej.z - wezel.z);
    const ile = Math.min(0.75, d / 3) / d;
    const g = gabaryt(u.przekroje.find((q) => q.id === p.przekroj)!);

    return { od: [wezel.x, wezel.y, wezel.z], do: [wezel.x + (dalej.x - wezel.x) * ile, wezel.y + (dalej.y - wezel.y) * ile, wezel.z + (dalej.z - wezel.z) * ile], h: g.h / 1000, b: g.b / 1000 };
  }));

  const utwierdzony = (v: typeof A) => v.podpora?.wiezy.wokolZ === 'zablokowany';
  const { N, pion, bok } = z.zestaw;

  const miejsceSily = (M: number, Mbok: number, p: typeof A): Punkt => {
    const [y, v] = [M / N, -Mbok / N].map((q) => Math.min(Math.max(q!, -NAJDALEJ_OD_OSI_M), NAJDALEJ_OD_OSI_M)) as [number, number];

    return { x: p.x + ey[0] * y + ez[0] * v, y: p.y + ey[1] * y + ez[1] * v, z: p.z + ey[2] * y + ez[2] * v };
  };

  return {
    dol: [A.x, A.y, A.z], L, osie, przekroj: s.dane.przekroj, geometria: s.wynik.geometria, zbrojenie: e.zbrojenie, przesuniecie: naObrazie(kszt.przy(k), powiekszenie(kszt, L), L),
    kolor: (t) => {
      if (!kolory) return ['var(--dane-1)', 'var(--tlo)', 0.25];
      const v = miedzyTrzema(trzy, t);

      if (v > 1 + 1e-6) return ['var(--zle)', 'var(--zle)', 0];

      return v < 0.5 ? ['var(--dane-1)', 'var(--dane-2)', 2 * Math.max(v, 0)] : ['var(--dane-2)', 'var(--dane-3)', 2 * v - 1];
    },
    naDole: ex[1] > 0 && A.podpora ? (utwierdzony(A) ? 'blok' : 'przegub') : null,
    naGorze: sam && ostatni.podpora ? (utwierdzony(ostatni) ? 'blok' : 'plyta') : null,
    sasiedzi, mimosrody: N > 1 ? [miejsceSily(pion.poczatek, bok.poczatek, A), miejsceSily(pion.koniec, bok.koniec, ostatni)] : null,
  };
}

const wokol = (px: number, py: number, pz: number, r: number): Punkt[] => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([p, q]) => ({ x: px + p!, y: py, z: pz + q! }));

function skrajnePunkty(o: ReturnType<typeof opis>): Punkt[] {
  const ex = wiersz(o.osie, 0);
  const [x, y, z] = o.dol;
  const a = o.naDole ? Math.max(0.55, (2 * Math.max(o.geometria.h, o.geometria.b)) / 1000) / 2 : Math.max(o.geometria.h, o.geometria.b) / 2000;
  const g = o.naGorze === 'plyta' ? 1.9 * a : a;

  return [
    ...wokol(x, y - (o.naDole ? (o.naDole === 'przegub' ? 0.42 : 0.32) : 0), z, a), ...wokol(x + ex[0] * o.L, y + ex[1] * o.L + (o.naGorze === 'blok' ? 0.3 : 0), z + ex[2] * o.L, g),
    ...o.sasiedzi.map((s) => punkt(s.do)), ...(o.mimosrody ?? []),
  ];
}

const MARGINESY = { szeroki: { lewo: 40, prawo: 40, gora: SILA.dlugosc + 48, dol: 56 }, waski: { lewo: 8, prawo: 8, gora: SILA.dlugosc + 30, dol: 12 } } as const;

const podpisyPodstawy = ([x, y]: Px): PoleTekstu[] => {
  const { obok, nizej } = PODPIS_W_PODSTAWIE;

  return [poleTekstu({ x: x + obok, y: y + nizej, tekst: NAJDLUZSZY_MIMOSROD, kotwica: 'start' }), poleTekstu({ x: x - obok, y: y + nizej, tekst: NAJDLUZSZY_MIMOSROD, kotwica: 'end' })];
};

export function ogladanySlup(o: OpisBryly, waski: boolean): OgladaneRownolegle {
  const [ex, ey, ez] = [wiersz(o.osie, 0), wiersz(o.osie, 1), wiersz(o.osie, 2)];
  const { h, b } = o.geometria;
  const wSlupie = ({ x, y, z }: Punkt): Punkt => ({ x: o.dol[0] + ex[0] * x + ey[0] * y + ez[0] * z, y: o.dol[1] + ex[1] * x + ey[1] * y + ez[1] * z, z: o.dol[2] + ex[2] * x + ey[2] * y + ez[2] * z });

  return rownolegle({
    punkty: skrajnePunkty({ ...o, mimosrody: null }),
    czesci: [...trojkatyPudla({ x: 0, y: -h / 2000, z: -b / 2000 }, { x: o.L, y: h / 2000, z: b / 2000 }, wSlupie), ...o.sasiedzi.map((s): Czesc => [punkt(s.od), punkt(s.do)])],
    marginesy: MARGINESY[waski ? 'waski' : 'szeroki'], znacznik: { telefon: waski, nadDolemRysunku: waski ? 0 : NAD_LEGENDA_PX, napisy: (k) => (waski ? [] : podpisyPodstawy(rzut(k)(punkt(o.dol)))) }, naciagniecie: waski ? 8 : 20, najwiecejPxNaMetr: 320, najmniejszyWycinek: (0.35 * Math.max(h, b)) / 1000,
  });
}

import type { Krawedz, XY } from './kontur.ts';
import { brzegObszaru, type Obszar } from './pasma-klockow.ts';

export interface DozwoloneScinanie {
  x: boolean;
  y: boolean;
}

const NA_BRZEGU_MM = 0.01;

const OSTRZEJ_NIZ_PROSTA = 0.02;

const kierunekLuku = (s: XY, q: XY, kat: number): XY => {
  const r = Math.hypot(q.x - s.x, q.y - s.y);

  return { x: (-Math.sign(kat) * (q.y - s.y)) / r, y: (Math.sign(kat) * (q.x - s.x)) / r };
};

function kierunek({ a, b, luk }: Krawedz, q: XY): XY {
  if (luk) return kierunekLuku(luk.s, q, luk.kat);
  const l = Math.hypot(b.x - a.x, b.y - a.y);

  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
}

const blisko = (p: XY, q: XY): boolean => Math.hypot(p.x - q.x, p.y - q.y) < NA_BRZEGU_MM;

function lezyNa({ a, b }: Krawedz, q: XY): boolean {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const [wzdluz, wPoprzek] = [((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / l, ((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) / l];

  return Math.abs(wPoprzek) < NA_BRZEGU_MM && wzdluz >= NA_BRZEGU_MM && wzdluz <= l - NA_BRZEGU_MM;
}

const wzdluzScianki = ({ x, y }: XY): DozwoloneScinanie => ({ x: Math.abs(x) > 1e-9, y: Math.abs(y) > 1e-9 });

export function wolnyBrzeg(obszar: Obszar): (q: XY) => DozwoloneScinanie {
  const brzeg = brzegObszaru(obszar);

  return (q) => {
    const [dochodzi, wychodzi] = [brzeg.filter((k) => blisko(k.b, q)), brzeg.filter((k) => blisko(k.a, q))];

    const skrety = dochodzi.flatMap((k) => wychodzi.map((w) => {
      const [u, v] = [kierunek(k, q), kierunek(w, q)];

      return { skret: u.x * v.y - u.y * v.x, u };
    }));

    const [pierwszy] = skrety;

    if (pierwszy) {
      const wLewo = skrety.every(({ skret }) => skret > OSTRZEJ_NIZ_PROSTA);

      if (wLewo) return { x: false, y: false };
      const prosto = skrety.every(({ skret }) => Math.abs(skret) < 1e-9);

      return prosto ? wzdluzScianki(pierwszy.u) : { x: true, y: true };
    }

    const scianka = brzeg.find((k) => !k.luk && lezyNa(k, q));

    return scianka ? wzdluzScianki(kierunek(scianka, q)) : { x: true, y: true };
  };
}

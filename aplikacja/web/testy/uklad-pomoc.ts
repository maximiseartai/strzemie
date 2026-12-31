/** Dwa układy są tą samą konstrukcją, gdy mają te same reakcje i tak samo się przemieszczają, choć ich węzły i pręty nazywają się inaczej. */
import { powiel, wytnij } from '@strzemie/edycja/powiel';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { dodajPret, pustyUklad, type Punkt } from '@strzemie/edycja/uklad';
import { policzUklad, reakcjaWezla, ruchWezla, stanTeraz, type Policzony, type Uklad } from '@strzemie/uklady';

const wPlaszczyznie = ([x = 0, y = 0]: readonly number[]): Punkt => ({ x, y, z: 0 });

export function portalNaUtwierdzeniach(): Uklad {
  const u = [[[0, 0], [0, 4]], [[0, 4], [6, 4]], [[6, 4], [6, 0]]].reduce((q, [a = [], b = []]) => dodajPret(q, wPlaszczyznie(a), wPlaszczyznie(b)).u, pustyUklad());

  return ustawPodpore(u, new Set(u.wezly.filter((w) => w.y === 0).map((w) => w.id)), { rodzaj: 'utwierdzenie', kat: 0, wBok: false });
}

export function zNastepnaRama(u: Uklad, odstep: number): Uklad {
  const tyl = Math.min(...u.wezly.map((w) => w.z));
  const zTylu = new Set(u.wezly.filter((w) => w.z === tyl).map((w) => w.id));
  const kawalek = wytnij(u, u.prety.filter((p) => zTylu.has(p.od) && zTylu.has(p.do)).map((p) => p.id));

  return kawalek ? powiel(u, { kawalek, jak: [{ rodzaj: 'przesuniecie', o: { x: 0, y: 0, z: -odstep } }], polacz: true }).u : u;
}

export function policzony(u: Uklad): Policzony {
  const w = policzUklad(u);
  if (!w.ok) throw new Error(w.uwagi.map((q) => q.tresc).join(' '));
  return w;
}

/** null = ta sama konstrukcja, a inaczej zdanie, co się różni. */
export function roznica(wzor: Uklad, narysowany: Uklad): string | null {
  const [a, b] = [policzony(wzor), policzony(narysowany)];
  const [sa, sb] = [stanTeraz(a), stanTeraz(b)];
  const naj = Math.max(...wzor.wezly.flatMap((_, i) => ruchWezla(sa, i).przesuniecie.map(Math.abs)), 1e-9);
  const [dl1, dl2] = [a, b].map((w) => w.model.prety.reduce((s, p) => s + p.L, 0)) as [number, number];
  if (Math.abs(dl1 - dl2) > 1e-6) return `razem ${dl2} m prętów zamiast ${dl1}`;
  for (const [i, w] of wzor.wezly.entries()) {
    // W miejscu, gdzie pręty leżą na sobie, są dwa węzły, a pion mają wspólny.
    const j = narysowany.wezly.findIndex((q) => Math.hypot(q.x - w.x, q.y - w.y, q.z - w.z) < 2e-3);
    if (j < 0) return `brak węzła w (${w.x}, ${w.y}, ${w.z})`;
    const [ra, rb] = [reakcjaWezla(sa, i), reakcjaWezla(sb, j)];
    for (const k of [0, 1, 2] as const) {
      if (Math.abs(ra.sila[k] - rb.sila[k]) > 1e-3 * Math.max(1, Math.abs(ra.sila[k]))) return `reakcja ${k} w (${w.x}, ${w.y}, ${w.z}): ${rb.sila[k]} zamiast ${ra.sila[k]}`;
      if (Math.abs(ra.moment[k] - rb.moment[k]) > 1e-3 * Math.max(1, Math.abs(ra.moment[k]))) return `moment ${k} w (${w.x}, ${w.y}, ${w.z}): ${rb.moment[k]} zamiast ${ra.moment[k]}`;
    }
    const [ua, ub] = [ruchWezla(sa, i).przesuniecie[1], ruchWezla(sb, j).przesuniecie[1]];
    if (Math.abs(ua - ub) > 1e-3 * naj) return `ugięcie w (${w.x}, ${w.y}, ${w.z}): ${ub} zamiast ${ua} mm`;
  }
  return null;
}

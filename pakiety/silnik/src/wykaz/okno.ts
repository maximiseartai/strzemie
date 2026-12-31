import type { ElementRysunku, Punkt2 } from './dxf.ts';

export interface Okno {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

type Odcinek = readonly [Punkt2, Punkt2];

const RESZTA = 1e-6;

export function odcinekWOknie([a, b]: Odcinek, { x0, y0, x1, y1 }: Okno): Odcinek | null {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  let [od, dokad] = [0, 1];

  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]] as const) {
    if (Math.abs(p) < RESZTA) {
      if (q < -RESZTA) return null;
      continue;
    }

    if (p < 0) od = Math.max(od, q / p);
    else dokad = Math.min(dokad, q / p);
  }

  if (dokad - od < RESZTA) return null;
  const w = (t: number): Punkt2 => [a[0] + t * dx, a[1] + t * dy];

  return [w(od), w(dokad)];
}

const BOKOW_OKREGU = 48;

const okragJakoLamana = ([x, y]: Punkt2, r: number): Punkt2[] => Array.from({ length: BOKOW_OKREGU }, (_, i) => (2 * Math.PI * i) / BOKOW_OKREGU).map((kat) => [x + r * Math.cos(kat), y + r * Math.sin(kat)]);

const boki = (punkty: readonly Punkt2[], zamknieta: boolean): Odcinek[] => punkty.slice(0, zamknieta ? undefined : -1).map((a, i) => [a, punkty[(i + 1) % punkty.length]!]);

function przytnijElement(e: ElementRysunku, okno: Okno): ElementRysunku[] {
  const kreski = (odcinki: readonly Odcinek[]): ElementRysunku[] => odcinki.flatMap((odcinek) => {
    const widoczny = odcinekWOknie(odcinek, okno);

    return widoczny ? [{ typ: 'linia', warstwa: e.warstwa, a: widoczny[0], b: widoczny[1] }] : [];
  });

  switch (e.typ) {
    case 'linia': return kreski([[e.a, e.b]]);
    case 'lamana': return kreski(boki(e.punkty, e.zamknieta ?? false));
    case 'okrag': { const [[x, y], r] = [e.srodek, e.r];

      return x - r >= okno.x0 && x + r <= okno.x1 && y - r >= okno.y0 && y + r <= okno.y1 ? [e] : kreski(boki(okragJakoLamana(e.srodek, r), true)); }

    case 'tekst': return e.p[0] >= okno.x0 && e.p[0] <= okno.x1 && e.p[1] >= okno.y0 && e.p[1] <= okno.y1 ? [e] : [];
    default: return e satisfies never;
  }
}

export const przytnij = (elementy: readonly ElementRysunku[], okno: Okno): ElementRysunku[] => elementy.flatMap((e) => przytnijElement(e, okno));

export type Przedzial = readonly [od: number, dokad: number];

export function granicePodzialu([od, dokad]: Przedzial, najwiecej: number, omijane: readonly Przedzial[]): number[] {
  const ile = Math.max(1, Math.ceil((dokad - od) / najwiecej - RESZTA));
  const wolne = (v: number): boolean => omijane.every(([a, b]) => v <= a + RESZTA || v >= b - RESZTA);
  const granice = [od];

  for (let i = 1; i < ile; i++) {
    const rowno = od + (i * (dokad - od)) / ile;
    const miesciSie = (v: number): boolean => v > granice.at(-1)! && v - granice.at(-1)! <= najwiecej && dokad - v <= (ile - i) * najwiecej;
    const [najblizsze] = [rowno, ...omijane.flat()].filter((v) => miesciSie(v) && wolne(v)).toSorted((a, b) => Math.abs(a - rowno) - Math.abs(b - rowno));
    granice.push(najblizsze ?? Math.min(granice.at(-1)! + najwiecej, Math.max(rowno, dokad - (ile - i) * najwiecej)));
  }

  return [...granice, dokad];
}

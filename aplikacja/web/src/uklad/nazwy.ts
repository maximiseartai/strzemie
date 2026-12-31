import type { Uklad } from '@strzemie/uklady';
import { glebia, type Kamera, type Px } from '../kamera/rzut.ts';
import { poleNachodzi, type PoleTekstu } from '../ui/etykiety.ts';
import type { Rozmieszczenie } from './rozmieszczenie.ts';

export interface NazwaWezla {
  wezel: string;
  x: number;
  y: number;
}

const LITERA = { szer: 10, wys: 13 } as const;

const OD_WEZLA = { x: 8, y: 7 } as const;

const PROMIEN_WEZLA = 6;

const ZNAK_PODPORY = { bok: 20, wys: 26 } as const;

const NAJWIECEJ_WEZLOW = 80;

const NAD_WEZLEM = 15;

const STRONY = [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]] as const;

function przecina([ax, ay]: Px, [bx, by]: Px, { x0, y0, x1, y1 }: PoleTekstu): boolean {
  let [od, dokad] = [0, 1];

  for (const [start, zmiana, dol, gora] of [[ax, bx - ax, x0, x1], [ay, by - ay, y0, y1]] as const) {
    if (Math.abs(zmiana) < 1e-9) {
      if (start < dol || start > gora) return false;
    } else {
      const [t1, t2] = [(dol - start) / zmiana, (gora - start) / zmiana];

      od = Math.max(od, Math.min(t1, t2));
      dokad = Math.min(dokad, Math.max(t1, t2));
    }
  }

  return od <= dokad;
}

const wokol = ([x, y]: Px, bok: number, gora = bok, dol = bok): PoleTekstu => ({ x0: x - bok, x1: x + bok, y0: y - gora, y1: y + dol });

function przyWezle([x, y]: Px, [wPrawo, wDol]: (typeof STRONY)[number], ileLiter: number): PoleTekstu {
  const szer = LITERA.szer * ileLiter;
  const x0 = wPrawo === 0 ? x - szer / 2 : wPrawo > 0 ? x + OD_WEZLA.x : x - OD_WEZLA.x - szer;
  const pionowo = wPrawo === 0 ? NAD_WEZLEM : OD_WEZLA.y;
  const y0 = wDol > 0 ? y + pionowo : y - pionowo - LITERA.wys;

  return { x0, x1: x0 + szer, y0, y1: y0 + LITERA.wys };
}

export function nazwyWezlow(u: Uklad, k: Kamera, r: Rozmieszczenie, zawsze: ReadonlySet<string>, zajete: readonly PoleTekstu[] = []): NazwaWezla[] {
  const opisywane = u.wezly.length > NAJWIECEJ_WEZLOW ? u.wezly.filter((w) => zawsze.has(w.id)) : u.wezly;
  const prety = u.prety.map((p) => [r.wezly.get(p.od)!, r.wezly.get(p.do)!] as const);

  const przeszkody: PoleTekstu[] = [
    ...zajete,
    ...r.podpisy.filter((p) => !p.ukryty).map((p) => p.pole),
    ...r.podpory.map((p) => wokol(r.wezly.get(p.wezel)!, ZNAK_PODPORY.bok, 0, ZNAK_PODPORY.wys)),
    ...[...r.wezly.values()].map((q) => wokol(q, PROMIEN_WEZLA)),
  ];

  const odNajblizszego = opisywane.toSorted((a, b) => Number(zawsze.has(b.id)) - Number(zawsze.has(a.id)) || glebia(k, b) - glebia(k, a));

  const opisane: Px[] = [];

  return odNajblizszego.flatMap(({ id }) => {
    const [x, y] = r.wezly.get(id)!;

    if (opisane.some((q) => Math.hypot(q[0] - x, q[1] - y) < PROMIEN_WEZLA)) return [];

    const miejsca = STRONY.map((strona) => przyWezle([x, y], strona, id.length));
    const wolne = miejsca.find((m) => !przeszkody.some((p) => poleNachodzi(m, p)) && !prety.some(([a, b]) => przecina(a, b, m)));
    const pole = wolne ?? (zawsze.has(id) ? miejsca[0]! : null);

    if (!pole) return [];

    przeszkody.push(pole);
    opisane.push([x, y]);

    return [{ wezel: id, x: pole.x0, y: pole.y1 - 2 }];
  });
}

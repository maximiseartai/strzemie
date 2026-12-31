import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

/** Ścieżki SVG dla symboli statycznych. */

const f = (v: number): string => zKropka(v);

/** Grot o wierzchołku w (x, y), skierowany wzdłuż (dx, dy). */
export function grot(x: number, y: number, dx: number, dy: number, rozmiar: number): string {
  const d = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / d, dy / d];
  const [bx, by] = [x - ux * rozmiar, y - uy * rozmiar];
  const w = rozmiar * 0.5;

  return `M${f(x)} ${f(y)}L${f(bx - uy * w)} ${f(by + ux * w)}L${f(bx + uy * w)} ${f(by - ux * w)}Z`;
}

/** Łuk elipsy z grotem na końcu. Kąty w stopniach, 0 w prawo, rosną zgodnie z zegarem. */
export function luk(cx: number, cy: number, rx: number, ry: number, od: number, doo: number, rozmiarGrotu: number): { linia: string; grot: string } {
  const punkt = (stopnie: number): [number, number] => {
    const a = (stopnie * Math.PI) / 180;

    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  };

  const zegar = doo > od;
  const [x1, y1] = punkt(od);
  const [x2, y2] = punkt(doo);
  const a = (doo * Math.PI) / 180;
  const znak = zegar ? 1 : -1;
  const [tx, ty] = [-rx * Math.sin(a) * znak, ry * Math.cos(a) * znak];
  const t = Math.hypot(tx, ty) || 1;
  const [gx, gy] = [x2 + (tx / t) * rozmiarGrotu * 0.5, y2 + (ty / t) * rozmiarGrotu * 0.5];

  return {
    linia: `M${f(x1)} ${f(y1)}A${f(rx)} ${f(ry)} 0 ${Math.abs(doo - od) > 180 ? 1 : 0} ${zegar ? 1 : 0} ${f(x2)} ${f(y2)}`,
    grot: grot(gx, gy, tx, ty, rozmiarGrotu),
  };
}

/** Kreskowanie podłoża: ukośne kreski pod odcinkiem albo obok ściany. */
export function kreskowanie(x1: number, x2: number, y: number, dl: number, co = 4): string {
  let d = '';

  for (let x = x1 + 3; x <= x2 + 0.1; x += co) d += `M${f(x)} ${f(y)}L${f(x - dl)} ${f(y + dl)}`;

  return d;
}

export function kreskowanieSciany(x: number, y1: number, y2: number, strona: -1 | 1, co = 5, dl = 6): string {
  let d = '';

  for (let y = y1; y <= y2 - dl / 2; y += co) d += `M${f(x)} ${f(y)}L${f(x + strona * dl)} ${f(y + dl)}`;

  return d;
}

/** Kształt obciążenia rozłożonego nad linią `y0`. Zmiana znaku na odcinku daje dwa trójkąty. */
export function ksztaltPasma(x1: number, x2: number, y0: number, h1: number, h2: number): string {
  const zmianaZnaku = h1 * h2 < 0;
  const xZera = x1 + ((x2 - x1) * Math.abs(h1)) / (Math.abs(h1) + Math.abs(h2) || 1);
  const srodek = zmianaZnaku ? `L${f(xZera)} ${f(y0)}` : '';

  return `M${f(x1)} ${f(y0)}L${f(x1)} ${f(y0 - Math.abs(h1))}${srodek}L${f(x2)} ${f(y0 - Math.abs(h2))}L${f(x2)} ${f(y0)}Z`;
}

const CO_ILE_STRZALKA = 18;

const NAJNIZSZA_STRZALKA = 5;

function strzalkaPasma(x: number, y0: number, h: number): string {
  const wys = Math.abs(h);

  if (wys < NAJNIZSZA_STRZALKA) return '';
  const [ogon, koniec, kier] = h > 0 ? [y0 - wys, y0, -1] : [y0, y0 - wys, 1];

  return `M${f(x)} ${f(ogon)}V${f(koniec)}M${f(x - 2.5)} ${f(koniec + kier * 3.5)}L${f(x)} ${f(koniec)}L${f(x + 2.5)} ${f(koniec + kier * 3.5)}`;
}

export function strzalkiPasma(x1: number, x2: number, y0: number, h1: number, h2: number): string {
  return strzalkiOdcinkow([{ x1, x2, h1, h2 }], y0);
}

interface Odcinek {
  x1: number;
  x2: number;
  h1: number;
  h2: number;
}

export function strzalkiOdcinkow(odcinki: readonly Odcinek[], y0: number): string {
  const [x1, x2] = [wymagane(odcinki[0], 'odcinek wykresu').x1, wymagane(odcinki.at(-1), 'odcinek wykresu').x2];
  const ile = Math.max(Math.round((x2 - x1) / CO_ILE_STRZALKA), 1);

  return Array.from({ length: ile + 1 }, (_, i) => {
    const x = x1 + ((x2 - x1) * i) / ile;
    const o = odcinki.find((v) => x >= v.x1 - 0.01 && x <= v.x2 + 0.01);

    return o ? strzalkaPasma(x, y0, o.h1 + ((o.h2 - o.h1) * (x - o.x1)) / (o.x2 - o.x1 || 1)) : '';
  }).join('');
}

export function obrysOdcinkow(odcinki: readonly Odcinek[], y0: number): string {
  const punkty = odcinki.flatMap(({ x1, x2, h1, h2 }): (readonly [number, number])[] => {
    const wZerze: (readonly [number, number])[] = h1 * h2 < 0 ? [[x1 + ((x2 - x1) * h1) / (h1 - h2), 0]] : [];

    return [[x1, h1], ...wZerze, [x2, h2]];
  });

  return `M${f(wymagane(punkty[0], 'punkt wykresu')[0])} ${f(y0)}${punkty.map(([x, h]) => `L${f(x)} ${f(y0 - Math.abs(h))}`).join('')}L${f(wymagane(punkty.at(-1), 'punkt wykresu')[0])} ${f(y0)}Z`;
}

/** Strzałki w paśmie obciążenia, które działa wzdłuż belki. */
export function strzalkiWzdluz(x1: number, x2: number, y0: number, h1: number, h2: number, strona: 1 | -1): string {
  const ile = Math.max(Math.round((x2 - x1) / 26), 1);
  let d = '';

  for (let i = 0; i < ile; i++) {
    const wys = Math.abs(h1 + ((h2 - h1) * (i + 0.5)) / ile);

    if (wys < 5) continue;
    const y = y0 - wys / 2;
    const srodek = x1 + ((x2 - x1) * (i + 0.5)) / ile;
    const [od, doo] = [srodek - strona * 8, srodek + strona * 8];
    d += `M${f(od)} ${f(y)}H${f(doo)}M${f(doo - strona * 3.5)} ${f(y - 2.5)}L${f(doo)} ${f(y)}L${f(doo - strona * 3.5)} ${f(y + 2.5)}`;
  }

  return d;
}

/** Małe pętle w paśmie: moment skręcający rozłożony na długości. */
export function petlePasma(x1: number, x2: number, y0: number, h1: number, h2: number): string {
  const ile = Math.max(Math.round((x2 - x1) / 22), 1);
  let d = '';

  for (let i = 0; i < ile; i++) {
    const t = (i + 0.5) / ile;
    const x = x1 + (x2 - x1) * t;
    const h = h1 + (h2 - h1) * t;
    const r = Math.abs(h) / 2 - 1.5;

    if (r < 2.5) continue;
    const { linia } = luk(x, y0 - Math.abs(h) / 2, 3.5, r, h > 0 ? -120 : 120, h > 0 ? 100 : -100, 3);
    const yk = y0 - Math.abs(h) / 2 + (h > 0 ? r : -r);
    const k = h > 0 ? -1 : 1;
    d += `${linia}M${f(x + 2.5)} ${f(yk + k * 3)}L${f(x - 1)} ${f(yk)}L${f(x + 2.5)} ${f(yk + 1)}`;
  }

  return d;
}

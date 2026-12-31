/** Milimetry na piksele: kadr, który trzyma rysunek pod palcem, i ścieżki SVG z prawdziwymi łukami. Bez Reacta. */
import type { Kontur, Krawedz, Ramka, XY } from '@strzemie/silnik';

/** x w prawo, y w górę, tak jak w klockach. */
export interface Rzut {
  /** px na mm. */
  skala: number;
  x: (mm: number) => number;
  y: (mm: number) => number;
}

export interface Kadr {
  skala: number;
  /** Miejsce punktu (0, 0), px. */
  x0: number;
  y0: number;
  szer: number;
  wys: number;
}

export const rzut = ({ skala, x0, y0 }: Kadr): Rzut => ({ skala, x: (mm) => x0 + mm * skala, y: (mm) => y0 - mm * skala });

/** Miejsce na wymiary i podpisy wokół przekroju, px. */
const MARGINES = 60;
/** W spoczynku rysunek nie wypełnia pola, żeby było gdzie dołożyć następny klocek. */
const WYPELNIENIE = 0.72;

export function kadrDla({ x0, y0, x1, y1 }: Ramka, szer: number, wys: number): Kadr {
  const [b, h] = [Math.max(x1 - x0, 1), Math.max(y1 - y0, 1)];
  const skala = Math.min(((szer - 2 * MARGINES) * WYPELNIENIE) / b, ((wys - 2 * MARGINES) * WYPELNIENIE) / h, 12);
  return { skala, x0: szer / 2 - ((x0 + x1) / 2) * skala, y0: wys / 2 + ((y0 + y1) / 2) * skala, szer, wys };
}

/** Zostawia poprzedni kadr, dopóki przekrój się w nim mieści i nie jest za mały. W trakcie gestu zostawia go zawsze. */
export function dopasujKadr(poprzedni: Kadr | null, ramka: Ramka, szer: number, wys: number, trwa: boolean): Kadr {
  const nowy = kadrDla(ramka, szer, wys);
  if (!poprzedni || poprzedni.szer !== szer || poprzedni.wys !== wys) return nowy;
  const r = rzut(poprzedni);
  const wPolu = r.x(ramka.x0) >= MARGINES / 2 && r.x(ramka.x1) <= szer - MARGINES / 2 && r.y(ramka.y1) >= MARGINES / 2 && r.y(ramka.y0) <= wys - MARGINES / 2;
  return trwa || (wPolu && poprzedni.skala > 0.6 * nowy.skala) ? poprzedni : nowy;
}

const n = (v: number): string => String(Math.round(v * 100) / 100);
const punkt = (r: Rzut, p: XY): string => `${n(r.x(p.x))} ${n(r.y(p.y))}`;

function doKonca(r: Rzut, { b, luk }: Krawedz): string {
  if (!luk) return `L${punkt(r, b)}`;
  // Na ekranie y idzie w dół, a obrót przeciwny do zegara dalej wygląda na przeciwny. W SVG to kierunek 0.
  return `A${n(luk.r * r.skala)} ${n(luk.r * r.skala)} 0 ${Math.abs(luk.kat) > Math.PI + 1e-9 ? 1 : 0} ${luk.kat > 0 ? 0 : 1} ${punkt(r, b)}`;
}

export const sciezka = (kontury: readonly Kontur[], r: Rzut): string =>
  kontury.map((k) => k.map((q, i) => `${i === 0 ? `M${punkt(r, q.a)}` : ''}${doKonca(r, q)}${i === k.length - 1 ? 'Z' : ''}`).join('')).join('');

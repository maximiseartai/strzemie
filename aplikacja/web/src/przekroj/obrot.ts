/** Skręcanie na rysunku: powiększenie kąta i pętle, po których krążą naprężenia. Czysta geometria, bez Reacta. */
import type { NaprezeniaStyczne, Tablica } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import type { Rzut } from './uklad.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

/** Największy obrót na rysunku, stopnie. Mniejszego nie widać, a przy większym trudno porównać go z cieniem. */
const NAJWIEKSZY = 12;
const NA_STOPNIE = 180 / Math.PI / 1000;

/**
 * Kąt w miejscu `x`, stopnie, i jego powiększenie. Powiększenie zależy od największego obrotu w belce,
 * więc jest stałe, gdy ogląda się kolejne miejsca, i widać, gdzie belka obraca się bardziej.
 */
export function obrotNaRysunku(stacje: Tablica, kat: Tablica, x: number): { katowo: number; powiekszenie: number } {
  let i = 0;
  while (i < stacje.length - 2 && element(stacje, i + 1) < x) i++;
  const [a, b] = [element(stacje, i), element(stacje, i + 1)];
  const u = b > a ? Math.min(Math.max((x - a) / (b - a), 0), 1) : 0;
  const najwiekszy = kat.reduce((m, v) => (Number.isFinite(v) ? Math.max(m, Math.abs(v)) : m), 0) * NA_STOPNIE;
  return { katowo: (wymagane(kat[i], 'kąt') + (wymagane(kat[i + 1], 'kąt') - wymagane(kat[i], 'kąt')) * u) * NA_STOPNIE, powiekszenie: najwiekszy > 0 ? okragla(NAJWIEKSZY / najwiekszy) : 1 };
}

/** Największa z liczb 1, 2, 5, 10, 20… nie większa niż `v`. */
function okragla(v: number): number {
  if (v < 1) return 1;
  const rzad = 10 ** Math.floor(Math.log10(v));
  return (v / rzad >= 5 ? 5 : v / rzad >= 2 ? 2 : 1) * rzad;
}

/** Obrót belki to zwykle setne części stopnia, więc pokazujemy dwie cyfry znaczące, ale nie dalej niż do tysięcznych. */
export function stopnie(v: number): string {
  const modul = Math.abs(v);
  return `${zapis(modul, modul < 0.0005 ? 0 : Math.min(Math.max(1 - Math.floor(Math.log10(modul)), 0), 3))}°`;
}

export interface Petla {
  rura: number;
  /** Zamknięta linia środkowa ścianek. */
  linia: string;
  /** Średnia grubość ścianki, px. */
  grubosc: number;
  groty: string[];
}

/** Połowa podstawy grotu, px. W wąskiej pętli maleje, żeby groty z przeciwnych ścianek się nie zlały. */
const GROT = 5;

/**
 * Silnik podaje kierunek na lewym końcu odciętej części, a rysunek pokazuje jej prawy koniec, tak jak powierzchnia cięcia na bryle.
 * Na przeciwnych ścianach naprężenia mają przeciwne zwroty, dlatego grot stoi przy `od`, a nie przy `do`.
 */
export function petlePrzeplywu(scianki: NaprezeniaStyczne['skrecanie'], r: Rzut): Petla[] {
  return [...Map.groupBy(scianki, (s) => s.rura)].map(([rura, obwod]) => {
    const punkty = obwod.map((s) => ({ x: r.z(s.od.z), y: r.y(s.od.y) }));
    const dalsze = obwod.map((s) => ({ x: r.z(s.do.z), y: r.y(s.do.y) }));
    const bokGrotu = obwod.map((_, i) => Math.hypot(wymagane(dalsze[i], 'dalszy punkt').x - wymagane(punkty[i], 'punkt wykresu').x, wymagane(dalsze[i], 'dalszy punkt').y - wymagane(punkty[i], 'punkt wykresu').y));
    const polGrotu = Math.max(Math.min(GROT, Math.min(...bokGrotu) * 0.45), 2);
    // Przy odwrotnym zwrocie momentu silnik zamienia końce ścianek, więc obwód trzeba złożyć z tych, które po sobie następują.
    const naroza = punkty.map((p, i) => (bliskie(wymagane(dalsze[i], 'dalszy punkt'), wymagane(punkty[(i + 1) % punkty.length], 'punkt wykresu')) ? p : wymagane(dalsze[i], 'dalszy punkt')));
    return {
      rura,
      linia: `M${naroza.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}Z`,
      grubosc: (obwod.reduce((s, q) => s + q.t, 0) / obwod.length) * r.skala,
      groty: obwod.flatMap((_, i) => (wymagane(bokGrotu[i], 'bok grotu') < 4 * polGrotu ? [] : [grot(wymagane(dalsze[i], 'dalszy punkt'), wymagane(punkty[i], 'punkt wykresu'), polGrotu)])),
    };
  });
}

const n = (v: number): string => String(Math.round(v * 10) / 10);
const bliskie = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => Math.hypot(a.x - b.x, a.y - b.y) < 0.01;

/** Grot w środku odcinka, zwrócony od `a` do `b`. @param s połowa jego podstawy */
function grot(a: { x: number; y: number }, b: { x: number; y: number }, s: number): string {
  const dl = Math.hypot(b.x - a.x, b.y - a.y);
  const [kx, ky] = [(b.x - a.x) / dl, (b.y - a.y) / dl];
  const [x, y] = [(a.x + b.x) / 2 + kx * s, (a.y + b.y) / 2 + ky * s];
  const [tx, ty] = [x - kx * 2 * s, y - ky * 2 * s];
  return `M${n(x)} ${n(y)}L${n(tx - ky * s)} ${n(ty + kx * s)}L${n(tx + ky * s)} ${n(ty - kx * s)}Z`;
}

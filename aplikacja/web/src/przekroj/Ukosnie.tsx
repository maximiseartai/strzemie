/** Przekrój zgięty w dwóch kierunkach: pochylona oś obojętna, naprężenia w narożach i krzywa nośności. */
import type { Analiza, StanPrzekroju, Tablica } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { Pojecie, type UchwytDymkow } from './Dymki.tsx';
import { najblizszaStacja } from './odczyt.ts';
import type { Uklad } from './uklad.ts';
import css from './przekroj.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { element, wymagane } from '@strzemie/silnik/krotki';

type Punkt = readonly [number, number];
type OsNaRysunku = { a: Punkt; b: Punkt; sciskana: string; rozciagana: string };

/** Prosta ε = 0 i obie półpłaszczyzny, w pikselach. Beton wycina z nich obrys. */
export function osNaRysunku({ os, naroza = [] }: Pick<StanPrzekroju, 'os' | 'naroza'>, u: Pick<Uklad, 'y' | 'z' | 'gora' | 'dol' | 'przekroj'>): OsNaRysunku | null {
  if (!os) return null;
  const { kat, punkt } = os;
  const a = (kat * Math.PI) / 180;
  // Kąt jest dodatni, gdy oś wznosi się ku patrzącemu, a dodatnie z jest na rysunku po lewej.
  const [kx, ky] = [-Math.cos(a), -Math.sin(a)];
  const srodek: Punkt = [u.z(punkt.z), u.y(punkt.y)];
  const D = 4 * (u.dol - u.gora + u.przekroj.do);
  const [p, q]: [Punkt, Punkt] = [[srodek[0] - kx * D, srodek[1] - ky * D], [srodek[0] + kx * D, srodek[1] + ky * D]];
  const sciskane = naroza.reduce((m, n) => (n.epsilon < m.epsilon ? n : m), wymagane(naroza[0], 'naroże'));
  const [sx, sy] = [u.z(sciskane.z) - srodek[0], u.y(sciskane.y) - srodek[1]];
  const znak = Math.sign(-ky * sx + kx * sy) || 1;
  const [nx, ny] = [-ky * znak * D, kx * znak * D];
  const pole = (w: 1 | -1) => `M${[p, q, [q[0] + w * nx, q[1] + w * ny], [p[0] + w * nx, p[1] + w * ny]].map(([x, y]) => `${zKropka(x)} ${zKropka(y)}`).join('L')}Z`;
  // Na rysunku kreska wystaje poza beton tylko trochę.
  const naBetonie = naroza.map((n) => (u.z(n.z) - srodek[0]) * kx + (u.y(n.y) - srodek[1]) * ky);
  const odcinek = (t: number): Punkt => [srodek[0] + kx * t, srodek[1] + ky * t];
  const odleglosci = naBetonie.length > 0 ? przeciecia(naroza.map((n) => [u.z(n.z), u.y(n.y)] as const), srodek, [kx, ky]) : [0, 0];
  return { a: odcinek(Math.min(...odleglosci) - 6), b: odcinek(Math.max(...odleglosci) + 6), sciskana: pole(1), rozciagana: pole(-1) };
}

/** Odległości wzdłuż prostej, w których przecina ona obrys. */
function przeciecia(obrys: readonly Punkt[], [x0, y0]: Punkt, [kx, ky]: Punkt): number[] {
  const wynik = obrys.flatMap(([ax, ay], i) => {
    const [bx, by] = wymagane(obrys[(i + 1) % obrys.length], 'naroże');
    const [da, db] = [(ay - y0) * kx - (ax - x0) * ky, (by - y0) * kx - (bx - x0) * ky];
    if (da * db > 0 || da === db) return [];
    const t = da / (da - db);
    return [(ax + (bx - ax) * t - x0) * kx + (ay + (by - ay) * t - y0) * ky];
  });
  return wynik.length > 1 ? wynik : [-20, 20];
}

/**
 * Naprężenia w narożach. Prostokąt ma ich cztery i wszystkie coś mówią. W przekroju z półkami zostają najbardziej ściskane i najbardziej
 * rozciągane, bo to one rozstrzygają, a dwanaście liczb by się zlało.
 */
export function narozaDoPodpisu(naroza: NonNullable<StanPrzekroju['naroza']>): NonNullable<StanPrzekroju['naroza']> {
  if (naroza.length <= 4) return naroza;
  const skrajne = [naroza.reduce((m, n) => (n.epsilon < m.epsilon ? n : m)), naroza.reduce((m, n) => (n.epsilon > m.epsilon ? n : m))];
  return [...new Set(skrajne)];
}

export function Naroza({ u, naroza, uchwyt }: { u: Uklad; naroza: NonNullable<StanPrzekroju['naroza']>; uchwyt: UchwytDymkow }) {
  /** Liczba stoi na zewnątrz betonu: po lewej, gdy na tej wysokości nic nie wystaje dalej w lewo. Dodatnie z jest po lewej. */
  const poLewej = ({ y, z }: (typeof naroza)[number]) => naroza.every((n) => Math.abs(n.y - y) > 1 || n.z <= z);
  return (
    <Pojecie uchwyt={uchwyt} tytul="Naprężenie w narożach" tresc="Belka zgina się w dwóch kierunkach naraz, więc najmocniej pracuje naroże, a nie cała krawędź. Minus to ściskanie, plus to rozciąganie, w MPa. Zero przy rozciąganiu znaczy, że beton tam pękł.">
      {narozaDoPodpisu(naroza).map((n) => {
        const [x, y] = [u.z(n.z), u.y(n.y)];
        const lewa = poLewej(n);
        const wGorze = y < (u.gora + u.dol) / 2;
        return <text key={`${n.y}:${n.z}`} x={x + (lewa ? -6 : 6)} y={y + (wGorze ? 4 : -3)} className={css.wartosc} textAnchor={lewa ? 'end' : 'start'}>{liczba(n.sigma, 'sigmaBetonu')}</text>;
      })}
    </Pojecie>
  );
}

const TRESC_OSI = 'Na tej linii beton nie jest ani ściskany, ani rozciągany. Jest pochylona, bo belka zgina się też w bok, i leży zwykle pod większym kątem niż sama siła: w bok belka jest słabsza.';

export function OsUkosna({ os: { a, b }, kat, uchwyt }: { os: OsNaRysunku; kat: number; uchwyt: UchwytDymkow }) {
  return (
    <Pojecie uchwyt={uchwyt} nazwa="oś obojętna" tytul={`Oś obojętna, ${liczba(Math.abs(kat), 'wymiar')}° od poziomu`} tresc={TRESC_OSI}>
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={css.pole} stroke="transparent" strokeWidth="12" data-pomocnicze="" />
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={css.os} />
    </Pojecie>
  );
}

const WYSOKOSC = 208;
const MARGINES = { lewy: 40, prawy: 16, gora: 24, dol: 36 };

/** Punkt na krzywej w kierunku (Mz, My). null, gdy krzywa nie otacza zera, czyli sama siła podłużna już ją wyczerpuje. */
export function naKrzywej(punkty: readonly Punkt[], My: number, Mz: number): Punkt | null {
  const dl = Math.hypot(My, Mz);
  if (dl === 0) return null;
  const [ky, kz] = [My / dl, Mz / dl];
  let naj = 0;
  punkty.forEach(([y1, z1], i) => {
    const [y2, z2] = wymagane(punkty[(i + 1) % punkty.length], 'punkt wykresu');
    const [da, db] = [y1 * kz - z1 * ky, y2 * kz - z2 * ky];
    if (da * db > 0 || da === db) return;
    const t = da / (da - db);
    naj = Math.max(naj, (y1 + (y2 - y1) * t) * ky + (z1 + (z2 - z1) * t) * kz);
  });
  return naj > 0 ? [naj * ky, naj * kz] : null;
}

/** Krzywa tej sekcji przy najbliższej sile podłużnej i obliczeniowe obciążenie w tym miejscu. */
export function nosnoscUkosna({ x: stacje, krzywe, stany: { sgn } }: Analiza, sekcjaStacji: ArrayLike<number>, x: number, wytezenie: Tablica): { punkty: readonly Punkt[]; N: number; My: number; Mz: number } | null {
  const i = najblizszaStacja(stacje, x, wytezenie);
  const { M, N, bok } = sgn.sily;
  const n = N?.[i] ?? 0;
  const sekcji = (krzywe ?? []).filter((k) => k.sekcja === sekcjaStacji[i]);
  const krzywa = sekcji.reduce<(typeof sekcji)[number] | null>((a, b) => (a && Math.abs(a.N - n) <= Math.abs(b.N - n) ? a : b), null);
  return krzywa && { punkty: krzywa.punkty, N: krzywa.N, My: element(M, i), Mz: bok?.M[i] ?? 0 };
}

/** Każdy punkt wewnątrz krzywej przekrój przeniesie. Odcinek od zera przez obciążenie do krzywej pokazuje, ile jeszcze zostało. */
export function KrzywaNosnosci({ dane: { punkty, N, My, Mz }, szerokosc, uchwyt }: { dane: NonNullable<ReturnType<typeof nosnoscUkosna>>; szerokosc: number; uchwyt: UchwytDymkow }) {
  const zakres = (v: readonly number[]) => [Math.min(...v, 0), Math.max(...v, 0)] as const;
  const [zOd, zDo] = zakres([...punkty.map((p) => p[1]), Mz]);
  const [yOd, yDo] = zakres([...punkty.map((p) => p[0]), My]);
  // Dodatni moment rozciąga dół i przód, więc na wykresie idzie w dół i w lewo, tak jak na przekroju wyżej.
  const px = (Mbok: number) => MARGINES.lewy + ((zDo - Mbok) / (zDo - zOd)) * (szerokosc - MARGINES.lewy - MARGINES.prawy);
  const py = (M: number) => MARGINES.gora + ((M - yOd) / (yDo - yOd)) * (WYSOKOSC - MARGINES.gora - MARGINES.dol);
  const na = ([M, Mbok]: Punkt) => `${zKropka(px(Mbok))} ${zKropka(py(M))}`;
  const granica = naKrzywej(punkty, My, Mz);
  const [x, y] = [px(Mz), py(My)];
  const tekst = `${liczba(My, 'moment')} i ${zJednostka(Mz, 'moment')}`;
  const pol = szerokoscTekstu(tekst, PISMO) / 2;
  return (
    <svg className={css.rysunek} width={szerokosc} height={WYSOKOSC} role="group" aria-label={`Krzywa nośności. Obciążenie obliczeniowe: moment w pionie ${zJednostka(My, 'moment')}, w bok ${zJednostka(Mz, 'moment')}.`}>
      <Pojecie
        uchwyt={uchwyt} tytul="Nośność w obu kierunkach"
        tresc={`Każda para momentów wewnątrz krzywej jest bezpieczna. Kropka to obciążenie obliczeniowe w tym miejscu, a odcinek od niej do krzywej to zapas.${Math.abs(N) >= 0.05 ? ` Krzywa jest dla siły podłużnej ${zJednostka(N, 'sila')}.` : ''}`}
      >
        <text x="0" y="12" className={css.objasniony}>nośność w obu kierunkach, kNm</text>
      </Pojecie>
      <path d={`M${punkty.map(na).join('L')}Z`} className={css.krzywa} />
      <path d={`M${px(zDo)} ${py(0)}H${px(zOd)}M${px(0)} ${py(yOd)}V${py(yDo)}`} className={css.zero} />
      {granica ? <path d={`M${px(0)} ${py(0)}L${na(granica)}`} className={css.promien} /> : null}
      <text x={px(0) + 4} y={WYSOKOSC - MARGINES.dol + 14} className={css.podpis}>M<tspan dy="2.5" className="indeks">y</tspan><tspan dy="-2.5"> {liczba(yDo, 'wymiar')}</tspan></text>
      <text x={MARGINES.lewy - 4} y={py(0) + 4} className={css.podpis} textAnchor="end">M<tspan dy="2.5" className="indeks">z</tspan><tspan dy="-2.5"> {liczba(zDo, 'wymiar')}</tspan></text>
      <circle cx={x} cy={y} r="4" className={css.punktObciazenia} />
      <text x={Math.min(Math.max(x, pol + 2), szerokosc - pol - 2)} y={y - 10} className={css.wartosc} textAnchor="middle">{tekst}</text>
    </svg>
  );
}

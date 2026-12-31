import { liczba } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { useXPrzekroju } from '../stan/analiza.ts';
import css from './wykresy.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const KROKI = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20];

/** Podziałka pozioma. Krok jest najmniejszy, przy którym podpisy mają co najmniej 96 px odstępu. */
/** @param bezKursora nad osią nie stoi znacznik miejsca, więc żaden podpis nie musi mu ustępować */
export function Os({ os, wysokosc, bezKursora = false }: { os: OsX; wysokosc: number; bezKursora?: boolean }) {
  const miejsce = os.doPx(useXPrzekroju());
  const kursor = bezKursora ? -1000 : miejsce;
  const pxNaMetr = os.doPx(1) - os.doPx(0);
  const krok = KROKI.find((k) => k * pxNaMetr >= 96) ?? 20;
  const ile = Math.floor(os.L / krok + 1e-6);
  const miejsca = Array.from({ length: ile + 1 }, (_, i) => i * krok);
  // Koniec belki ma podpis zawsze, a sąsiednia podziałka ustępuje mu miejsca.
  if (os.L - wymagane(miejsca.at(-1), 'miejsce') > 1e-6) {
    if ((os.L - wymagane(miejsca.at(-1), 'miejsce')) * pxNaMetr < 34) miejsca.pop();
    miejsca.push(os.L);
  }
  const wymiar = Number.isInteger(krok) && Number.isInteger(os.L) ? 'wymiar' : krok === 0.25 || !Number.isInteger(os.L * 10) ? 'polozenie' : 'sila';
  return (
    <svg className={css.os} width={os.szerokosc} height={wysokosc} aria-hidden>
      <line x1={os.doPx(0)} x2={os.doPx(os.L)} y1={0.5} y2={0.5} />
      {miejsca.map((x) => (
        <g key={x}>
          <line x1={os.doPx(x)} x2={os.doPx(x)} y1={0} y2={5} />
          {/* Podpis pod znacznikiem kursora byłby ucięty w połowie. */}
          {Math.abs(os.doPx(x) - kursor) < 40 ? null : <text x={os.doPx(x)} y={wysokosc - 6} textAnchor="middle">{liczba(x, wymiar)}</text>}
        </g>
      ))}
      {!bezKursora && kursor < os.doPx(0) + 8 ? null : <text x={os.doPx(0) - 22} y={wysokosc - 6} textAnchor="end">m</text>}
    </svg>
  );
}

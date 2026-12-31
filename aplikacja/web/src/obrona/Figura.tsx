import { zJednostka } from '../format.ts';
import { PISMO } from '../ui/etykiety.ts';
import { MARGINES_FIGURY, type Figura, type Wymiar } from './figury.ts';
import css from './obrona.module.css';

const NAJMNIEJSZY_PRET_PX = 2;

const KRESKA_PX = 4;

const ODSUNIECIE_PX = { linia: 10, napis: 5 } as const;

const MM_W_M = 1000;

const dlugosc = (mm: number, jednostka: Figura['jednostka']): string => (jednostka === 'm' ? zJednostka(mm / MM_W_M, 'polozenie') : zJednostka(mm, 'wymiar'));

const POD_LINIA_PX = ODSUNIECIE_PX.linia + ODSUNIECIE_PX.napis + PISMO * 0.75;

function LiniaWymiarowa({ w: { pion, od, do: dokad }, skala, f: { wys, jednostka } }: { w: Wymiar; skala: number; f: Figura }) {
  const { lewo, brzeg } = MARGINES_FIGURY;
  const poczatek = pion ? brzeg : lewo;
  const [a, b] = [poczatek + od * skala, poczatek + dokad * skala];
  const stala = pion ? lewo - ODSUNIECIE_PX.linia : brzeg + wys * skala + ODSUNIECIE_PX.linia;
  const srodek = (a + b) / 2;
  const kreska = (v: number): string => (pion ? `M${stala - KRESKA_PX} ${v + KRESKA_PX}L${stala + KRESKA_PX} ${v - KRESKA_PX}` : `M${v - KRESKA_PX} ${stala + KRESKA_PX}L${v + KRESKA_PX} ${stala - KRESKA_PX}`);

  return (
    <g className={css.wymiar}>
      <path d={`${pion ? `M${stala} ${a}V${b}` : `M${a} ${stala}H${b}`}${kreska(a)}${kreska(b)}`} />
      {pion ? <text transform={`translate(${stala - ODSUNIECIE_PX.napis} ${srodek}) rotate(-90)`}>{dlugosc(dokad - od, jednostka)}</text>
        : <text x={srodek} y={brzeg + wys * skala + POD_LINIA_PX}>{dlugosc(dokad - od, jednostka)}</text>}
    </g>
  );
}

export function RysunekFigury({ f, skala, opis }: { f: Figura; skala: number; opis: string }) {
  const { lewo, dol, brzeg } = MARGINES_FIGURY;

  return (
    <svg className={css.figura} width={Math.ceil(lewo + f.szer * skala + brzeg)} height={Math.ceil(brzeg + f.wys * skala + dol)} role="img" aria-label={opis}>
      <g transform={`translate(${lewo} ${brzeg}) scale(${skala})`}>
        <path className={css.beton} d={f.beton} />
        <path className={css.strzemiona} d={f.strzemiona} />
        <path className={css.prety} d={f.prety} />
        {f.kropki.map(({ x, y, r }) => <circle key={`${x} ${y}`} className={css.kropka} cx={x} cy={y} r={Math.max(r, NAJMNIEJSZY_PRET_PX / skala)} />)}
      </g>
      {f.wymiary.map((w) => <LiniaWymiarowa key={w.pion ? 'pion' : 'poziom'} w={w} skala={skala} f={f} />)}
    </svg>
  );
}

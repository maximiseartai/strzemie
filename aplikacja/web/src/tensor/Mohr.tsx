import { kolaMohra, OSIE, type Tensor, type Wektor3 } from '@strzemie/silnik';
import { W4 } from '../przemieszczenia/liczby.ts';
import css from './tensor.module.css';

const [DOL, BOKI, GORA] = [44, 40, 26];

const DOLNE = ['₁', '₂', '₃'] as const;

export interface PunktMohra {
  nazwa: string;
  sigma: number;
  tau: number;
}

export const punktyScian = (t: Tensor): PunktMohra[] => [
  { nazwa: '1', sigma: t['11'], tau: Math.hypot(t['12'], t['13']) },
  { nazwa: '2', sigma: t['22'], tau: Math.hypot(t['12'], t['23']) },
  { nazwa: '3', sigma: t['33'], tau: Math.hypot(t['13'], t['23']) },
];

export function TrzyKola({ glowne, punkty, szer, wys }: { glowne: Wektor3; punkty: readonly PunktMohra[]; szer: number; wys: number }) {
  const [duze, prawe, lewe] = kolaMohra(glowne);
  const promien = Math.max(duze.promien, 1e-9);
  const skala = Math.min((szer / 2 - BOKI) / promien, (wys - DOL - GORA) / promien);
  const os = wys - DOL;
  const x = (sigma: number) => szer / 2 + (sigma - duze.srodek) * skala;
  const luk = ({ srodek, promien: r }: { srodek: number; promien: number }) => `M${x(srodek - r)} ${os}A${r * skala} ${r * skala} 0 0 1 ${x(srodek + r)} ${os}Z`;
  const zero = x(0);

  return (
    <svg width={szer} height={wys} role="group" aria-label={`Trzy koła Mohra. Największe τ to ${W4(duze.promien)} MPa`}>
      <path className={css.miedzyKolami} fillRule="evenodd" d={`${luk(duze)}${luk(prawe)}${luk(lewe)}`} />
      {[duze, prawe, lewe].map((k, i) => <path key={i} className={css.kolo} d={luk(k)} />)}
      <path className={css.osMohra} d={`M8 ${os}H${szer - 8}`} />
      {zero > 12 && zero < szer - 12 ? <path className={css.osMohra} d={`M${zero} ${GORA - 10}V${os + 5}`} /> : null}
      <path className={css.szczyt} d={`M${x(duze.srodek)} ${os}V${os - duze.promien * skala}`} />
      <text className={css.podpis} x={x(duze.srodek)} y={os - duze.promien * skala - 8} textAnchor="middle">τ max {W4(duze.promien)}</text>
      {OSIE.map((i) => <text key={i} className={css.podpis} data-mocny="" x={x(glowne[i])} y={os + 18 + (i === 1 ? 15 : 0)} textAnchor="middle">σ{DOLNE[i]} {W4(glowne[i])}</text>)}
      {punkty.map((p) => (
        <g key={p.nazwa}>
          <circle className={css.punktMohra} cx={x(p.sigma)} cy={os - p.tau * skala} r={9} />
          <text className={css.numerPunktu} x={x(p.sigma)} y={os - p.tau * skala + 4} textAnchor="middle">{p.nazwa}</text>
        </g>
      ))}
    </svg>
  );
}

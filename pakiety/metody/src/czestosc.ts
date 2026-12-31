export const RAD_NA_S = { 'obr/min': (2 * Math.PI) / 60, 'rad/s': 1, Hz: 2 * Math.PI };

export type JednostkaCzestosci = keyof typeof RAD_NA_S;

export interface Czestosc {
  wartosc: number;
  jednostka: JednostkaCzestosci;
}

export const naRadianyNaSekunde = ({ wartosc, jednostka }: Czestosc): number => wartosc * RAD_NA_S[jednostka];

export const wJednostce = (pRadNaS: number, jednostka: JednostkaCzestosci): Czestosc => ({ wartosc: pRadNaS / RAD_NA_S[jednostka], jednostka });

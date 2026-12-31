import type { Analiza, GrupaPretow, IdStanu, Projekt, Tablica } from '@strzemie/silnik';
import { doArkusza, doMiejsc } from '@strzemie/silnik/zapis';
import { liczba } from './format.ts';
import { maBok, maSilePodluzna } from './kierunki.ts';

export const NAZWA_SKUTKU: Record<IdStanu, string> = {
  teraz: 'jak położone',
  sgn: 'obliczeniowe',
  charakterystyczna: 'charakterystyczne',
  quasiStala: 'quasi-stałe',
};

export type Odmiana = 'kropka' | 'excel';

const STRONA: Record<GrupaPretow['polozenie'], string> = { dol: 'dół', gora: 'góra', bok: 'boki' };

const nazwaGrupy = (g: GrupaPretow): string => `${STRONA[g.polozenie]} ${g.liczba}⌀${g.srednica} x ${liczba(g.odX, 'polozenie')} do ${liczba(g.doX, 'polozenie')}`;

const wCudzyslowie = (t: string): string => (/[;,"\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t);

export function csvBelki(projekt: Projekt, analiza: Analiza, stan: IdStanu, odmiana: Odmiana): string {
  const { x, sgn, nosnosci: R, stany } = analiza;
  const { sily, ugiecie, rysa, sigmaPretow, sigmaStrzemion } = stany[stan];
  const w = NAZWA_SKUTKU[stan];

  const kolumny: [string, Tablica][] = [
    ['M_Ed max [kNm]', sgn.Mmax], ['M_Ed min [kNm]', sgn.Mmin],
    ['V_Ed max [kN]', sgn.Vmax], ['V_Ed min [kN]', sgn.Vmin], ['V_Ed porównywane z V_Rd [kN]', analiza.VEdMiarodajne],
    ['T_Ed max [kNm]', sgn.Tmax], ['T_Ed min [kNm]', sgn.Tmin],
    ['M_Rd dół [kNm]', R.MRdDol], ['M_Rd góra [kNm]', R.MRdGora],
    ['V_Rdc [kN]', R.VRdc], ['V_Rds [kN]', R.VRds], ['V_Rdmax [kN]', R.VRdmax], ['V_Rd [kN]', R.VRd],
    ['T_Rdc [kNm]', R.TRdc], ['T_Rdmax [kNm]', R.TRdmax], ['T_Rd [kNm]', R.TRd],
    [`M ${w} [kNm]`, sily.M], [`V ${w} [kN]`, sily.V], [`T ${w} [kNm]`, sily.T],
    [`ugięcie ${w} [mm]`, ugiecie], [`rysa ${w} [mm]`, rysa],
    ...projekt.zbrojenie.prety.map((g, i): [string, Tablica] => [`σ ${nazwaGrupy(g)}, ${w} [MPa]`, sigmaPretow[i]!]),
    [`σ strzemiona ${w} [MPa]`, sigmaStrzemion],
    ...(maBok(analiza) && sgn.bok && sily.bok ? [
      ['M_Ed w bok max [kNm]', sgn.bok.Mmax], ['M_Ed w bok min [kNm]', sgn.bok.Mmin], ['V_Ed w bok max [kN]', sgn.bok.Vmax], ['V_Ed w bok min [kN]', sgn.bok.Vmin],
      ...(analiza.nosnosciBok ? [['M_Rd w bok przy tym kierunku [kNm]', analiza.nosnosciBok.MRd] as [string, Tablica]] : []),
      [`M w bok ${w} [kNm]`, sily.bok.M], [`V w bok ${w} [kN]`, sily.bok.V],
      ...(stany[stan].bok ? [[`ugięcie w bok ${w} [mm]`, stany[stan].bok.ugiecie] as [string, Tablica]] : []),
    ] as [string, Tablica][] : []),
    ...(maSilePodluzna(analiza) && sgn.N && sily.N ? [['N_Ed max [kN]', sgn.N.max], ['N_Ed min [kN]', sgn.N.min], [`N ${w} [kN]`, sily.N]] as [string, Tablica][] : []),
  ];

  const separator = odmiana === 'excel' ? ';' : ',';

  const wartosc = (v: number) => {
    if (!Number.isFinite(v)) return '';

    return doArkusza(doMiejsc(v, 6), odmiana === 'excel' ? ',' : '.');
  };

  const wiersze = Array.from(x, (v, i) => {
    const strona = x[i + 1] === v ? 'z lewej' : x[i - 1] === v ? 'z prawej' : '';

    return [wartosc(v), strona, ...kolumny.map(([, t]) => wartosc(t[i]!))];
  });

  const tekst = [['x [m]', 'miejsce skoku', ...kolumny.map(([nazwa]) => wCudzyslowie(nazwa))], ...wiersze].map((r) => `${r.join(separator)}\r\n`).join('');

  return odmiana === 'excel' ? `\ufeff${tekst}` : tekst;
}

import { Kawalki, type Sekcja } from '../notka/Strony.tsx';
import css from './opis.module.css';

export interface Luka {
  readonly dlaAutora?: string;
  readonly dlaCzytelnika?: string;
}

export interface LukiPozycji {
  readonly tytul: string;
  readonly luki: readonly Luka[];
}

export interface PunktyPozycji {
  readonly tytul: string;
  readonly punkty: readonly string[];
}

const punkty = (co: keyof Luka, lista: readonly LukiPozycji[]): PunktyPozycji[] => lista.flatMap(({ tytul, luki }) => {
  const tegoRodzaju = luki.flatMap((q) => q[co] ?? []);

  return tegoRodzaju.length > 0 ? [{ tytul, punkty: tegoRodzaju }] : [];
});

export const doDopisania = (lista: readonly LukiPozycji[]): PunktyPozycji[] => punkty('dlaAutora', lista);

export const autor = (dlaAutora: string): Luka => ({ dlaAutora });

export const czytelnik = (dlaCzytelnika: string): Luka => ({ dlaCzytelnika });

export function sekcjePozaObliczeniami(lista: readonly LukiPozycji[]): Sekcja[] {
  const pozaObliczeniami = punkty('dlaCzytelnika', lista);

  if (pozaObliczeniami.length === 0) return [];

  return [{
    klucz: 'brakuje', tytul: 'Czego obliczenia nie obejmują', wCalosci: true,
    tresc: <Kawalki>{pozaObliczeniami.map((d) => <div key={d.tytul} className={css.dopisz}><h3>{d.tytul}</h3><ul>{d.punkty.map((q) => <li key={q}>{q}</li>)}</ul></div>)}</Kawalki>,
  }];
}

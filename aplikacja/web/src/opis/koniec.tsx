import { Kawalki, type Sekcja } from '../notka/Strony.tsx';
import css from './opis.module.css';

export interface DoDopisania {
  tytul: string;
  punkty: string[];
}

export const sekcjaDoDopisania = (lista: readonly DoDopisania[]): Sekcja => ({
  klucz: 'brakuje', tytul: 'Czego program nie sprawdził i co trzeba dopisać samemu', odNowejStrony: true,
  tresc: <Kawalki>{lista.map((d) => <div key={d.tytul} className={css.dopisz}><h3>{d.tytul}</h3><ul>{d.punkty.map((q) => <li key={q}>{q}</li>)}</ul></div>)}</Kawalki>,
});

import { NAZWY_POMYLEK } from '@strzemie/silnik';
import type { MozliwaPomylka, PoliczonaPomylka } from './licz.ts';
import { wybierzPomylke } from './stan.ts';
import css from './pomylka.module.css';

interface Props {
  lista: readonly PoliczonaPomylka[];
  czynna: MozliwaPomylka;
}

export function Lista({ lista, czynna }: Props) {
  return (
    <fieldset className={css.lista}>
      <legend className="tylko-czytnik">Pomyłka na budowie</legend>
      {lista.map((p) => (
        <label key={p.id} data-wybrana={p.id === czynna.id || undefined} data-niemozliwa={!p.ok || undefined}>
          <input type="radio" name="pomylka" checked={p.id === czynna.id} disabled={!p.ok} onChange={() => wybierzPomylke(p.id)} />
          <span>{NAZWY_POMYLEK[p.id]}</span>
          {p.ok ? null : <span className={css.powod}>{p.powod}</span>}
        </label>
      ))}
    </fieldset>
  );
}

import { NAZWY_POMYLEK } from '@strzemie/silnik';
import { Wybor } from '../ui/index.tsx';
import type { MozliwaPomylka, PoliczonaPomylka } from './licz.ts';
import { wybierzPomylke } from './stan.ts';
import css from './pomylka.module.css';

interface Props {
  lista: readonly PoliczonaPomylka[];
  czynna: MozliwaPomylka;
  zwinieta: boolean;
}

export function Lista({ lista, czynna, zwinieta }: Props) {
  if (zwinieta) {
    return (
      <div className={css.wybor}>
        <Wybor nazwa="Pomyłka na budowie" wartosc={czynna.id} opcje={lista.flatMap((p) => (p.ok ? [{ wartosc: p.id, etykieta: NAZWY_POMYLEK[p.id] }] : []))} onZmiana={wybierzPomylke} />
      </div>
    );
  }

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

/** Prawy pasek słupa: kolory i strona, z której się patrzy. Układ taki sam jak przy belce. */
import { Check, CircleOff } from 'lucide-react';
import { WIDOKI_KAMERY, type IdWidoku } from '../scena/kadr.ts';
import { useWidok } from '../stan/widok.ts';
import { Dymek, KRESKA } from '../ui/index.tsx';
import { ZnakSil, ZnakZBoku, ZnakZGory, ZnakZPrzodu, ZnakZUkosa, type Znak } from '../ui/znaki.tsx';
import { patrz } from './patrz.ts';
import { ustawStan, useStanSlupa } from './stan.ts';
import css from '../scena/widok.module.css';

const KOLORY: readonly { wartosc: boolean; nazwa: string; Znak: Znak }[] = [{ wartosc: true, nazwa: 'Wytężenie', Znak: ZnakSil }, { wartosc: false, nazwa: 'Bez kolorów', Znak: CircleOff }];
const ZNAK_KAMERY: Record<IdWidoku, Znak> = { start: ZnakZUkosa, bok: ZnakZBoku, przod: ZnakZPrzodu, gora: ZnakZGory };
const naSlup = (): void => useWidok.setState((s) => ({ widok: s.widok === 'proba' ? 'proba' : '3d' }));

export function WidokSlupa() {
  const { kolory, widok } = useStanSlupa();
  return (
    <div className={css.widok}>
      <fieldset className={css.czesc}>
        <legend>Kolory na słupie</legend>
        {KOLORY.map(({ wartosc, nazwa, Znak: Z }) => (
          <label key={nazwa} className={css.pozycja}>
            <input type="radio" name="kolory-slupa" className="tylko-czytnik" checked={kolory === wartosc} onChange={() => { ustawStan({ kolory: wartosc }); naSlup(); }} />
            <Z strokeWidth={KRESKA} /><span>{nazwa}</span>{kolory === wartosc ? <Check size={16} /> : null}
          </label>
        ))}
      </fieldset>
      <div role="group" aria-label="Patrz">
        <h3>Patrz</h3>
        <div className={css.kamery}>
          {WIDOKI_KAMERY.map(({ id, nazwa, klawisz }) => {
            const Kierunek = ZNAK_KAMERY[id];
            return <Dymek key={id} tresc={`Klawisz ${klawisz}`}><button type="button" aria-pressed={widok === id} aria-keyshortcuts={klawisz} onClick={() => { naSlup(); patrz(id); }}><Kierunek strokeWidth={KRESKA} />{nazwa}</button></Dymek>;
          })}
        </div>
      </div>
    </div>
  );
}

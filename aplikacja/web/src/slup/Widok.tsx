/** Prawy pasek słupa: kolory i strona, z której się patrzy. Układ taki sam jak przy belce. */
import { Check, CircleOff } from 'lucide-react';
import { useWidok } from '../stan/widok.ts';
import { KRESKA } from '../ui/index.tsx';
import { ZnakSil, type Znak } from '../ui/znaki.tsx';
import { ustawStan, useStanSlupa } from './stan.ts';
import { UstawieniaSiatki } from '../siatka/UstawieniaSiatki.tsx';
import css from '../scena/widok.module.css';

const KOLORY: readonly { wartosc: boolean; nazwa: string; Znak: Znak }[] = [{ wartosc: true, nazwa: 'Wytężenie', Znak: ZnakSil }, { wartosc: false, nazwa: 'Bez kolorów', Znak: CircleOff }];
const naSlup = (): void => useWidok.setState((s) => ({ widok: s.widok === 'proba' ? 'proba' : '3d' }));

export function WidokSlupa() {
  const { kolory } = useStanSlupa();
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
      <UstawieniaSiatki />
    </div>
  );
}

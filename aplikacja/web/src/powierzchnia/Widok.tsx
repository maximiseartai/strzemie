/** Prawy pasek ściany i płyty: tło, na którym leży droga siły, i skąd się patrzy. Układ taki sam jak przy belce i konstrukcji. */
import type { ReactNode } from 'react';
import { Check, CircleOff } from 'lucide-react';
import { WIDOKI_KAMERY, type IdWidoku } from '../scena/kadr.ts';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { useWidok } from '../stan/widok.ts';
import { Dymek, KRESKA } from '../ui/index.tsx';
import { ZnakSil, ZnakScinania, ZnakZBoku, ZnakZGory, ZnakZPrzodu, ZnakZUkosa, type Znak } from '../ui/znaki.tsx';
import { ustaw, useEkran } from './stan.ts';
import { patrz } from './widok.ts';
import css from '../scena/widok.module.css';

const MAPY: readonly { id: 'sigma2' | 'sigma1' | null; nazwa: string; Znak: Znak }[] = [{ id: null, nazwa: 'Bez kolorów', Znak: CircleOff }, { id: 'sigma2', nazwa: 'Ściskanie betonu', Znak: ZnakSil }, { id: 'sigma1', nazwa: 'Rozciąganie betonu', Znak: ZnakScinania }];
const ZNAK_KAMERY: Record<IdWidoku, Znak> = { start: ZnakZUkosa, bok: ZnakZBoku, przod: ZnakZPrzodu, gora: ZnakZGory };

export default function WidokPowierzchni() {
  const { mapa, widok } = useEkran();
  const tarcza = usePowierzchnia((s) => s.powierzchnia?.praca === 'tarcza');
  return (
    <div className={css.widok}>
      {tarcza ? (
        <Czesc tytul="Kolory na ścianie">
          {MAPY.map(({ id, nazwa, Znak: Z }) => <Pozycja key={nazwa} grupa="kolory-sciany" nazwa={nazwa} Znak={Z} wybrana={mapa === id} onWybor={() => { ustaw({ mapa: id, pokaz: 'nitki' }); useWidok.setState({ widok: '3d' }); }} />)}
        </Czesc>
      ) : null}
      <div role="group" aria-label="Patrz">
        <h3>Patrz</h3>
        <div className={css.kamery}>
          {WIDOKI_KAMERY.map(({ id, nazwa, klawisz }) => {
            const Kierunek = ZNAK_KAMERY[id];
            return (
              <Dymek key={id} tresc={`Klawisz ${klawisz}`}>
                <button type="button" aria-pressed={widok === id} aria-keyshortcuts={klawisz} onClick={() => { useWidok.setState({ widok: '3d' }); patrz(id); }}><Kierunek strokeWidth={KRESKA} />{nazwa}</button>
              </Dymek>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const Czesc = ({ tytul, children }: { tytul: string; children: ReactNode }) => <fieldset className={css.czesc}><legend>{tytul}</legend>{children}</fieldset>;

function Pozycja({ grupa, nazwa, Znak: Z, wybrana, onWybor }: { grupa: string; nazwa: string; Znak: Znak; wybrana: boolean; onWybor: () => void }) {
  return (
    <label className={css.pozycja}>
      <input type="radio" name={grupa} className="tylko-czytnik" checked={wybrana} onChange={onWybor} />
      <Z strokeWidth={KRESKA} /><span>{nazwa}</span>{wybrana ? <Check size={16} /> : null}
    </label>
  );
}

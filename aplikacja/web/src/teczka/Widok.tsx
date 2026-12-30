/** Prawy pasek stropu: skąd na niego patrzymy. Kierunki i klawisze są takie jak przy belce. */
import { WIDOKI_KAMERY, type IdWidoku } from '../scena/kadr.ts';
import { useWidok } from '../stan/widok.ts';
import { Dymek, KRESKA } from '../ui/index.tsx';
import { ZnakZBoku, ZnakZGory, ZnakZPrzodu, ZnakZUkosa, type Znak } from '../ui/znaki.tsx';
import { useStrop } from './stan.ts';
import { patrz } from './widok.ts';
import css from '../scena/widok.module.css';

const ZNAK_KAMERY: Record<IdWidoku, Znak> = { start: ZnakZUkosa, bok: ZnakZBoku, przod: ZnakZPrzodu, gora: ZnakZGory };

/** Z rzutu kierunek prowadzi do 3D, bo na rzucie patrzy się tylko z góry. */
export function patrzNaStrop(id: IdWidoku): void {
  useStrop.setState({ kamera: id });
  if (useWidok.getState().widok === '3d') patrz(id);
  else useWidok.setState({ widok: '3d' });
}

export default function WidokStropu() {
  const kamera = useStrop((s) => s.kamera);
  const naRzucie = useWidok((s) => s.widok !== '3d');
  return (
    <div className={css.widok}>
      <div role="group" aria-label="Patrz">
        <h3>Patrz</h3>
        <div className={css.kamery}>
          {WIDOKI_KAMERY.map(({ id, nazwa, klawisz }) => {
            const Kierunek = ZNAK_KAMERY[id];
            return (
              <Dymek key={id} tresc={`Klawisz ${klawisz}`}>
                <button type="button" aria-pressed={!naRzucie && kamera === id} aria-keyshortcuts={klawisz} onClick={() => patrzNaStrop(id)}><Kierunek strokeWidth={KRESKA} />{nazwa}</button>
              </Dymek>
            );
          })}
        </div>
      </div>
    </div>
  );
}

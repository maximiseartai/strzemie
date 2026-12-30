/** Prawy pasek konstrukcji: co znaczą kolory, co jest na niej narysowane i skąd na nią patrzymy. Układ taki sam jak przy belce. */
import type { ReactNode } from 'react';
import { Check, CircleOff } from 'lucide-react';
import { WIDOKI_KAMERY, type IdWidoku } from '../scena/kadr.ts';
import { useWidok } from '../stan/widok.ts';
import { Dymek, KRESKA } from '../ui/index.tsx';
import { ZnakScinania, ZnakSil, ZnakWykresow, ZnakZBoku, ZnakZGory, ZnakZPrzodu, ZnakZUkosa, type Znak } from '../ui/znaki.tsx';
import { ustaw, useRysowanie } from './stan.ts';
import { patrz, podjedzGdyTrzeba } from './widok.ts';
import type { Wielkosc } from './wynik.ts';
import css from '../scena/widok.module.css';

const KOLORY: readonly { id: Wielkosc | null; nazwa: string; Znak: Znak }[] = [
  { id: 'M', nazwa: 'Moment zginający', Znak: ZnakWykresow }, { id: 'N', nazwa: 'Ściskanie i rozciąganie', Znak: ZnakSil }, { id: null, nazwa: 'Bez kolorów', Znak: CircleOff },
];
const WYKRESY: readonly { id: Wielkosc; nazwa: string; Znak: Znak }[] = [
  { id: 'M', nazwa: 'Moment zginający', Znak: ZnakWykresow }, { id: 'V', nazwa: 'Siła poprzeczna', Znak: ZnakScinania }, { id: 'N', nazwa: 'Siła podłużna', Znak: ZnakSil },
];
const ZNAK_KAMERY: Record<IdWidoku, Znak> = { start: ZnakZUkosa, bok: ZnakZBoku, przod: ZnakZPrzodu, gora: ZnakZGory };

const naRysunku = (): void => useWidok.setState({ widok: '3d' });

export default function WidokKonstrukcji() {
  const { kolory, wykres, widok } = useRysowanie();
  return (
    <div className={css.widok}>
      <Czesc tytul="Kolory na konstrukcji">
        {KOLORY.map(({ id, nazwa, Znak: Z }) => <Pozycja key={nazwa} rodzaj="radio" grupa="kolory" nazwa={nazwa} Znak={Z} wybrana={kolory === id} onWybor={() => { ustaw({ kolory: id }); naRysunku(); }} />)}
      </Czesc>
      <Czesc tytul="Rysunek na konstrukcji">
        {/* Dwa wykresy naraz zlałyby się w jeden, więc włączenie jednego gasi drugi. */}
        {WYKRESY.map(({ id, nazwa, Znak: Z }) => <Pozycja key={id} rodzaj="checkbox" grupa={`wykres-${id}`} nazwa={nazwa} Znak={Z} wybrana={wykres === id} onWybor={(tak) => { ustaw({ wykres: tak ? id : null }); naRysunku(); podjedzGdyTrzeba(); }} />)}
      </Czesc>
      <div role="group" aria-label="Patrz">
        <h3>Patrz</h3>
        <div className={css.kamery}>
          {WIDOKI_KAMERY.map(({ id, nazwa, klawisz }) => {
            const Kierunek = ZNAK_KAMERY[id];
            return (
              <Dymek key={id} tresc={`Klawisz ${klawisz}`}>
                <button type="button" aria-pressed={widok === id} aria-keyshortcuts={klawisz} onClick={() => { naRysunku(); patrz(id); }}><Kierunek strokeWidth={KRESKA} />{nazwa}</button>
              </Dymek>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const Czesc = ({ tytul, children }: { tytul: string; children: ReactNode }) => <fieldset className={css.czesc}><legend>{tytul}</legend>{children}</fieldset>;

function Pozycja({ rodzaj, grupa, nazwa, Znak: Z, wybrana, onWybor }: { rodzaj: 'radio' | 'checkbox'; grupa: string; nazwa: string; Znak: Znak; wybrana: boolean; onWybor: (tak: boolean) => void }) {
  return (
    <label className={css.pozycja}>
      <input type={rodzaj} name={grupa} className="tylko-czytnik" checked={wybrana} onChange={(e) => onWybor(e.target.checked)} />
      <Z strokeWidth={KRESKA} /><span>{nazwa}</span>{wybrana ? <Check size={16} /> : null}
    </label>
  );
}

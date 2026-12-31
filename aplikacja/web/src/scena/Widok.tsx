/** Zakładka „Widok”: co znaczą kolory, co jest narysowane na belce i skąd na nią patrzymy. */
import { useId, type ReactNode } from 'react';
import { Check, CircleOff, Gauge, Thermometer, ZoomIn } from 'lucide-react';
import { powiekszenieSkrecenia, type Model, type PolaStanu } from '@strzemie/silnik';
import { stopnie } from '../przekroj/obrot.ts';
import { useAnaliza, useDwaKierunki } from '../stan/analiza.ts';
import { ugiecieWypadkowe } from '@strzemie/edycja/kierunki';
import { naBryle, useWidok, type IdMapy } from '../stan/widok.ts';
import { Dymek, KRESKA } from '../ui/index.tsx';
import {
  ZnakBetonu, ZnakRys, ZnakScinania, ZnakStrzemienia, ZnakUgiecia, ZnakWykresow, ZnakZBoku, ZnakZGory, ZnakZPrzodu, ZnakZUkosa, type Znak,
} from '../ui/znaki.tsx';
import { WIDOKI_KAMERY, type IdWidoku } from './kadr.ts';
import { najwieksza, NAZWA_MAPY, opisSkali, skalaUgiecia } from './mapy.ts';
import type { WielkoscNaBelce } from './wykres.ts';
import css from './widok.module.css';
import { klucze } from '@strzemie/silnik/krotki';

const ZNAK_MAPY: Record<IdMapy, Znak> = {
  wytezenie: Gauge, ugiecie: ZnakUgiecia, betonNaprezenia: ZnakBetonu, stalNaprezenia: ZnakStrzemienia, rysy: ZnakRys, temperatura: Thermometer, brak: CircleOff,
};
const WYKRESY: readonly { id: WielkoscNaBelce; nazwa: string; Znak: Znak }[] = [{ id: 'M', nazwa: 'Moment zginający', Znak: ZnakWykresow }, { id: 'V', nazwa: 'Siła poprzeczna', Znak: ZnakScinania }];
const ZNAK_KAMERY: Record<IdWidoku, Znak> = { start: ZnakZUkosa, bok: ZnakZBoku, przod: ZnakZPrzodu, gora: ZnakZGory };

export default function Widok() {
  const wynik = useAnaliza();
  const stan = useWidok((s) => s.stan);
  const mapa = useWidok((s) => s.mapa);
  // Poza bryłą nie ma z czego patrzeć, więc żaden kierunek nie jest bieżący.
  const kierunek = useWidok((s) => (s.strona === 'belka' && s.widok === '3d' ? s.kierunek : null));
  return (
    <div className={css.widok}>
      <Czesc tytul="Kolory na belce">
        {/* Temperatura ma suwak minut w przekroju, więc włącza się ją tam. */}
        {klucze(NAZWA_MAPY).filter((m) => m !== 'temperatura' || mapa === m).map((m) => (
          <Pozycja key={m} rodzaj="radio" nazwa={NAZWA_MAPY[m]} Znak={ZNAK_MAPY[m]} wybrana={mapa === m} onWybor={() => naBryle({ mapa: m })} />
        ))}
      </Czesc>
      {/* W pożarze belka jest na obrazie prosta i bez wykresów, bo program liczy je dla belki bez ognia. */}
      {mapa !== 'temperatura' && wynik.ok ? <NaBelce model={wynik.model} pola={wynik.analiza.stany[stan]} /> : null}
      <div role="group" aria-label="Patrz">
        <h3>Patrz</h3>
        <div className={css.kamery}>
          {WIDOKI_KAMERY.map(({ id, nazwa, klawisz }) => {
            const Kierunek = ZNAK_KAMERY[id];
            return (
              <Dymek key={id} tresc={`Klawisz ${klawisz}`}>
                <button type="button" aria-pressed={kierunek === id} aria-keyshortcuts={klawisz} onClick={() => naBryle({ patrz: id })}><Kierunek strokeWidth={KRESKA} />{nazwa}</button>
              </Dymek>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function NaBelce({ model, pola }: { model: Model; pola: PolaStanu }) {
  const wybrany = useWidok((s) => s.wykresNaBelce);
  const powiekszone = useWidok((s) => s.powiekszone);
  const dwaKierunki = useDwaKierunki();
  const wykres = wybrany === 'auto' ? (dwaKierunki ? 'M' : null) : wybrany;
  const skala = skalaUgiecia(model, najwieksza(ugiecieWypadkowe(pola)));
  const skret = powiekszenieSkrecenia(pola.katSkrecenia);
  const opis = opisSkali(skala, skret);
  return (
    <Czesc tytul="Rysunek na belce">
      {/* Oba wykresy naraz zlałyby się w jeden, więc włączenie jednego gasi drugi. */}
      {WYKRESY.map(({ id, nazwa, Znak }) => (
        <Pozycja key={id} rodzaj="checkbox" nazwa={nazwa} Znak={Znak} wybrana={wykres === id} onWybor={(tak) => naBryle({ wykresNaBelce: tak ? id : null })} />
      ))}
      {skala > 1 || skret !== null ? <Pozycja rodzaj="checkbox" nazwa={opis} Znak={ZoomIn} wybrana={powiekszone} onWybor={(tak) => naBryle({ powiekszone: tak })} /> : <p>{opis}</p>}
      {skret === null ? null : <p>Naprawdę skręca się o {stopnie((najwieksza(pola.katSkrecenia) * 180) / Math.PI / 1000)}</p>}
    </Czesc>
  );
}

const Czesc = ({ tytul, children }: { tytul: string; children: ReactNode }) => <fieldset className={css.czesc}><legend>{tytul}</legend>{children}</fieldset>;

interface PropsPozycji {
  rodzaj: 'radio' | 'checkbox';
  nazwa: string;
  Znak: Znak;
  wybrana: boolean;
  onWybor: (tak: boolean) => void;
}

function Pozycja({ rodzaj, nazwa, Znak, wybrana, onWybor }: PropsPozycji) {
  const grupa = useId();
  return (
    <label className={css.pozycja}>
      <input type={rodzaj} name={rodzaj === 'radio' ? 'kolory-na-belce' : grupa} className="tylko-czytnik" checked={wybrana} onChange={(e) => onWybor(e.target.checked)} />
      <Znak strokeWidth={KRESKA} /><span>{nazwa}</span>{wybrana ? <Check size={16} /> : null}
    </label>
  );
}

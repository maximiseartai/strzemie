/** Jedna rzecz do kliknięcia i jedno zdanie o tym, co się teraz dzieje. Gdy belka pęka, obok staje osobny suwak filmu, bo to już czas, a nie obciążenie. */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Film, Pause, Play, RotateCcw, Weight } from 'lucide-react';
import type { Model } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { SuwakFilmu, Tempo } from '../scena/Odtwarzacz.tsx';
import { chwilePekania, type Pokaz } from '../stan/pokaz.ts';
import { zdanieKoncowe } from '../stan/zniszczenie.ts';
import { Przycisk } from '../ui/index.tsx';
import { stanProby, type Prowadzenie, type Stan as Chwila } from './prowadzenie.ts';
import { obciazenieTeraz, wytrzymala } from './slowa.ts';
import css from './stan.module.css';
import { opisPrzed } from './zdarzenia.ts';

const PRZYCISK: Record<Chwila, { nazwa: string; Ikona: typeof Pause }> = {
  poczatek: { nazwa: 'Dokładaj obciążenie', Ikona: Weight },
  gra: { nazwa: 'Zatrzymaj', Ikona: Pause },
  stoi: { nazwa: 'Dokładaj obciążenie', Ikona: Weight },
  peka: { nazwa: 'Puść dalej', Ikona: Play },
  koniec: { nazwa: 'Od nowa', Ikona: RotateCcw },
};

interface Props {
  model: Model;
  pokaz: Pokaz;
  prowadzenie: Prowadzenie;
  suma: number | null;
}

export function Stan({ model, pokaz, prowadzenie, suma }: Props) {
  const ile = useRef<HTMLElement>(null);
  const wobec = useRef<HTMLSpanElement>(null);
  const czas = useRef<HTMLSpanElement>(null);
  const stan = useSyncExternalStore(pokaz.sluchaj, () => stanProby(pokaz));
  const cala = useSyncExternalStore(pokaz.sluchaj, () => pokaz.t < 0);
  const opis = useSyncExternalStore(pokaz.sluchaj, () => (cala ? opisPrzed(pokaz.proba, pokaz.mnoznik) : pokaz.t >= pokaz.przebieg.czas ? zdanieKoncowe(model, pokaz, null) : (pokaz.chwila?.opis ?? '')));
  useLayoutEffect(() => {
    const ustaw = () => {
      if (czas.current) czas.current.textContent = `${zapis(Math.max(pokaz.t, 0), 2)}\u202fs`;
      const [a, b] = obciazenieTeraz(pokaz.mnoznik, suma);
      if (ile.current) ile.current.textContent = a;
      if (wobec.current) wobec.current.textContent = b && `, ${b}`;
    };
    ustaw();
    return pokaz.sluchaj(ustaw);
  }, [pokaz, suma, cala]);
  const { nazwa, Ikona } = PRZYCISK[stan];
  return (
    <div className={css.stan} data-film={cala ? undefined : ''}>
      <div className={css.przycisk}>
        <Przycisk wariant="glowny" onClick={prowadzenie.przycisk}><Ikona size={16} aria-hidden />{nazwa}</Przycisk>
      </div>
      <div className={css.slowa}>
        {cala ? <p key="obciazenie"><b ref={ile} /><span ref={wobec} /></p>
          : <p key="film"><b>{stan === 'koniec' ? wytrzymala(pokaz.proba.mnoznikGraniczny, suma) : 'Belka pęka'}</b></p>}
        <p>{opis}</p>
      </div>
      {cala ? null : (
        <div className={css.film}>
          <p><Film size={16} aria-hidden /><Tempo pokaz={pokaz} /><span ref={czas} /></p>
          <SuwakFilmu pokaz={pokaz} nazwa="Chwila pęknięcia" opis={opis} chwile={chwilePekania(pokaz.przebieg)} onKeyDown={prowadzenie.klawisz} />
        </div>
      )}
    </div>
  );
}

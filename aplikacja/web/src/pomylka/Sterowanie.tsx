import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { Pause, RotateCcw, SkipForward, Weight } from 'lucide-react';
import droga from '../proba/droga.module.css';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { Przycisk } from '../ui/index.tsx';
import css from './pomylka.module.css';
import { opisObciazenia } from './slowa.ts';
import { useZPokazu } from './useWspolnyPokaz.ts';
import type { Stan, WspolnyPokaz } from './wspolny-pokaz.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const GALKA_PX = 8;

const PROCENT = 100;

const PRZYCISK: Record<Stan, { nazwa: string; Znak: typeof Pause }> = {
  poczatek: { nazwa: 'Dokładaj obciążenie', Znak: Weight },
  gra: { nazwa: 'Zatrzymaj', Znak: Pause },
  stoi: { nazwa: 'Dokładaj dalej', Znak: Weight },
  koniec: { nazwa: 'Od nowa', Znak: RotateCcw },
};

export function Sterowanie({ pokaz, poPytaniu }: { pokaz: WspolnyPokaz; poPytaniu: boolean }) {
  const stan = useZPokazu<Stan>(pokaz, (p) => p.stan, 'poczatek');
  const procent = useZPokazu(pokaz, (p) => Math.round(PROCENT * p.mnoznik), 0);
  const bezRuchu = mniejRuchu();
  const opis = opisObciazenia(procent, wymagane(pokaz.belki[0].odcinki[0], 'odcinek').projekt.ciezarWlasny);
  const { nazwa, Znak } = bezRuchu && stan !== 'koniec' ? { nazwa: 'Następna chwila', Znak: SkipForward } : PRZYCISK[stan];

  const przeskocz = (kierunek: 1 | -1): void => {
    const cel = kierunek > 0 ? pokaz.przystanki.find((m) => m > pokaz.mnoznik) : pokaz.przystanki.findLast((m) => m < pokaz.mnoznik);

    if (cel !== undefined) pokaz.ustaw(cel);
  };

  const naPrzycisk = (): void => {
    if (stan === 'gra') pokaz.stoj();
    else if (!bezRuchu) pokaz.graj();
    else if (stan === 'koniec') pokaz.ustaw(0);
    else przeskocz(1);
  };

  const naKlawisz = (e: KeyboardEvent): void => {
    if (e.key === ' ') naPrzycisk();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') przeskocz(1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') przeskocz(-1);
    else return;

    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className={css.sterowanie}>
      <Przycisk znak={Znak} wariant="glowny" autoFocus={poPytaniu && stan === 'gra'} onClick={naPrzycisk}>{nazwa}</Przycisk>
      <Suwak pokaz={pokaz} opis={opis} onKeyDown={naKlawisz} />
      <p className={css.ile}>{opis}</p>
    </div>
  );
}

function Suwak({ pokaz, opis, onKeyDown }: { pokaz: WspolnyPokaz; opis: string; onKeyDown: (e: KeyboardEvent) => void }) {
  const suwak = useRef<HTMLInputElement>(null);
  const przebyta = useRef<HTMLElement>(null);
  const { koniec } = pokaz;
  const miejsce = (mnoznik: number): string => `calc(${GALKA_PX}px + (100% - ${2 * GALKA_PX}px) * ${mnoznik / koniec})`;

  useLayoutEffect(() => {
    const ustaw = (): void => {
      if (suwak.current) suwak.current.value = String(PROCENT * pokaz.mnoznik);

      if (przebyta.current) przebyta.current.style.transform = `scaleX(${pokaz.mnoznik / koniec})`;
    };

    ustaw();

    return pokaz.sluchaj(ustaw);
  }, [pokaz, koniec]);

  return (
    <div className={droga.tor} style={{ '--srodek': `${GALKA_PX}px` }}>
      <i className={droga.doPekniecia} style={{ right: GALKA_PX }} />
      <i ref={przebyta} className={droga.przebyta} />
      {koniec > 1 ? <i className={droga.wpisane} style={{ left: miejsce(1) }} /> : null}
      <input
        ref={suwak} type="range" min={0} max={PROCENT * koniec} step="any" defaultValue={0} aria-label="Obciążenie obu belek" aria-valuetext={opis}
        onPointerDown={pokaz.stoj} onInput={(e) => pokaz.ustaw(Number(e.currentTarget.value) / PROCENT)} onKeyDown={onKeyDown}
      />
    </div>
  );
}

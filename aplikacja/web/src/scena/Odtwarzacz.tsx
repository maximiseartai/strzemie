/** Pasek pod belką: jedno zdanie, odtwarzanie i suwak z kreską przy każdym zdarzeniu. */
import { type CSSProperties, type KeyboardEvent, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { trzyChwile, type Pokaz } from '../stan/pokaz.ts';
import { Dymek, Przycisk, Segmenty } from '../ui/index.tsx';
import { mniejRuchu } from './Kamera.tsx';
import css from './odtwarzacz.module.css';

interface Props {
  pokaz: Pokaz;
  nazwa: string;
  /** Co powiedzieć w bieżącej chwili. */
  zdanie: () => string;
  /** Kiedy coś się dzieje. Kreski na suwaku i przystanki strzałek. */
  chwile: readonly number[];
  /** Liczba na końcu suwaka. Czytana w każdej klatce. */
  podpis: () => string;
  /** Suwak zaczyna się od zera obciążenia, więc kto puści go za chwilą pęknięcia, ogląda resztę sam. */
  odZera?: boolean;
  /** Powrót do pytania „gdzie pęknie?” dla kogoś, kto je pominął. */
  onZgadnij?: (() => void) | undefined;
}

const DOKLADNOSC = 1000;

export const tempo = (pokaz: Pokaz): string => `do ${pokaz.zwolnienie} razy wolniej`;

export function Odtwarzacz({ pokaz, nazwa, zdanie, chwile, podpis, odZera = false, onZgadnij }: Props) {
  const suwak = useRef<HTMLInputElement>(null);
  const koniecSuwaka = useRef<HTMLSpanElement>(null);
  /** Chwycenie suwaka, zanim belka pękła. */
  const odCalej = useRef(false);
  // Suwak idzie za czasem w każdej klatce, a React rysuje pasek na nowo tylko wtedy, gdy zmienia się zdanie albo przycisk.
  const tekst = useSyncExternalStore(pokaz.sluchaj, zdanie);
  useSyncExternalStore(pokaz.sluchaj, () => `${pokaz.gra} ${pokaz.miejsce >= 1}`);
  useLayoutEffect(() => {
    const ustaw = () => {
      if (suwak.current) suwak.current.value = String(Math.round(pokaz.miejsce * DOKLADNOSC));
      if (koniecSuwaka.current) koniecSuwaka.current.textContent = podpis();
    };
    ustaw();
    return pokaz.sluchaj(ustaw);
  });
  const bezFilmu = mniejRuchu();
  if (bezFilmu && !odZera) return <TrzyStany pokaz={pokaz} nazwa={nazwa} tekst={tekst} onZgadnij={onZgadnij} />;

  const koniec = pokaz.miejsce >= 1;
  const przelacz = () => (pokaz.gra ? pokaz.stoj() : pokaz.graj());
  const naKlawisz = (e: KeyboardEvent) => {
    const kier = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (e.key === ' ' && !bezFilmu) przelacz();
    else if (kier === 0) return;
    else {
      const miejsca = [-pokaz.dojscie.czas, ...chwile, pokaz.przebieg.czas];
      pokaz.ustaw((kier > 0 ? miejsca.find((t) => t > pokaz.t + 1e-3) : miejsca.findLast((t) => t < pokaz.t - 1e-3)) ?? pokaz.t);
    }
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div className={css.odtwarzacz}>
      <Zdanie tekst={tekst} onZgadnij={koniec ? onZgadnij : undefined} />
      <div className={css.tor}>
        {bezFilmu ? null : (
          <Przycisk ikona={pokaz.gra ? 'Zatrzymaj' : koniec ? 'Jeszcze raz' : 'Odtwórz'} onClick={przelacz}>
            {pokaz.gra ? <Pause size={16} aria-hidden /> : koniec ? <RotateCcw size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          </Przycisk>
        )}
        <div className={css.suwak}>
          <input
            ref={suwak} type="range" min={0} max={DOKLADNOSC} defaultValue={0} aria-label={nazwa} aria-valuetext={tekst}
            onPointerDown={() => {
              odCalej.current = pokaz.t < 0;
              pokaz.stoj();
            }}
            onInput={(e) => pokaz.ustawMiejsce(Number(e.currentTarget.value) / DOKLADNOSC)}
            onPointerUp={() => {
              if (!odZera || !odCalej.current || pokaz.t < 0) return;
              if (bezFilmu) pokaz.ustaw(pokaz.przebieg.czas);
              else if (!koniec) pokaz.graj();
            }}
            onKeyDown={naKlawisz}
          />
          {chwile.map((t) => <i key={t} style={{ '--miejsce': pokaz.naSuwaku(t) } as CSSProperties} />)}
        </div>
        <Dymek tresc="Ruch jest policzony, a kształt odłamków przykładowy.">
          <span ref={koniecSuwaka} className={css.podpis} />
        </Dymek>
      </div>
    </div>
  );
}

function Zdanie({ tekst, onZgadnij }: { tekst: string; onZgadnij: (() => void) | undefined }) {
  return (
    <div className={css.zdanie}>
      <p>{tekst}</p>
      {onZgadnij ? <Przycisk onClick={onZgadnij}>Zgadnij, gdzie</Przycisk> : null}
    </div>
  );
}

const STANY = [{ wartosc: '0', etykieta: 'Przed' }, { wartosc: '1', etykieta: 'Pęka' }, { wartosc: '2', etykieta: 'Po' }] as const;

/** Kto poprosił system o mniej ruchu, dostaje trzy nieruchome obrazy tej samej historii. */
function TrzyStany({ pokaz, nazwa, tekst, onZgadnij }: Pick<Props, 'pokaz' | 'nazwa' | 'onZgadnij'> & { tekst: string }) {
  const chwile = trzyChwile(pokaz.przebieg);
  const biezacy = String(chwile.reduce((n, t, i) => (Math.abs(t - pokaz.t) < Math.abs(chwile[n]! - pokaz.t) ? i : n), 0)) as '0' | '1' | '2';
  return (
    <div className={css.odtwarzacz}>
      <Zdanie tekst={tekst} onZgadnij={biezacy === '2' ? onZgadnij : undefined} />
      <div className={css.stany}>
        <Segmenty nazwa={nazwa} wartosc={biezacy} opcje={STANY} onZmiana={(n) => pokaz.ustaw(chwile[Number(n)]!)} />
      </div>
    </div>
  );
}

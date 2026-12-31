/** Pasek pod pękającą belką: jedno zdanie, odtwarzanie i suwak filmu z kreską przy każdym zdarzeniu. */
import { type KeyboardEvent, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { MapPin, Pause, Play, RotateCcw } from 'lucide-react';
import { trzyChwile, type Pokaz } from '../stan/pokaz.ts';
import { Dymek, Przycisk, Segmenty } from '../ui/index.tsx';
import { mniejRuchu } from './Kamera.tsx';
import css from './odtwarzacz.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  pokaz: Pokaz;
  nazwa: string;
  /** Co powiedzieć w bieżącej chwili. */
  zdanie: () => string;
  /** Kiedy coś się dzieje. Kreski na suwaku i przystanki strzałek. */
  chwile: readonly number[];
  /** Powrót do pytania „gdzie pęknie?” dla kogoś, kto je pominął. */
  onZgadnij?: (() => void) | undefined;
}

export function Odtwarzacz({ pokaz, nazwa, zdanie, chwile, onZgadnij }: Props) {
  const tekst = useSyncExternalStore(pokaz.sluchaj, zdanie);
  useSyncExternalStore(pokaz.sluchaj, () => `${pokaz.gra} ${pokaz.miejsce >= 1}`);
  if (mniejRuchu()) return <TrzyStany pokaz={pokaz} nazwa={nazwa} tekst={tekst} onZgadnij={onZgadnij} />;

  const koniec = pokaz.miejsce >= 1;
  const przelacz = () => (pokaz.gra ? pokaz.stoj() : pokaz.graj());
  const naKlawisz = (e: KeyboardEvent) => {
    const kier = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (e.key === ' ') przelacz();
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
        <Przycisk znak={pokaz.gra ? Pause : koniec ? RotateCcw : Play} ikona={pokaz.gra ? 'Zatrzymaj' : koniec ? 'Jeszcze raz' : 'Odtwórz'} onClick={przelacz} />
        <SuwakFilmu pokaz={pokaz} nazwa={nazwa} opis={tekst} chwile={chwile} onKeyDown={naKlawisz} />
        <Tempo pokaz={pokaz} />
      </div>
    </div>
  );
}

const DOKLADNOSC = 1000;

interface PropsSuwaka {
  pokaz: Pokaz;
  nazwa: string;
  opis: string;
  chwile: readonly number[];
  onKeyDown: (e: KeyboardEvent) => void;
}

/** Czas pękania. Suwak idzie za nim w każdej klatce, bez pytania Reacta. Chwycenie zatrzymuje film. */
export function SuwakFilmu({ pokaz, nazwa, opis, chwile, onKeyDown }: PropsSuwaka) {
  const suwak = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const ustaw = () => {
      if (suwak.current) suwak.current.value = String(Math.round(pokaz.miejsce * DOKLADNOSC));
    };
    ustaw();
    return pokaz.sluchaj(ustaw);
  }, [pokaz]);
  return (
    <div className={css.suwak}>
      <input
        ref={suwak} type="range" min={0} max={DOKLADNOSC} defaultValue={0} aria-label={nazwa} aria-valuetext={opis}
        onPointerDown={pokaz.stoj} onInput={(e) => pokaz.ustawMiejsce(Number(e.currentTarget.value) / DOKLADNOSC)} onKeyDown={onKeyDown}
      />
      {chwile.map((t) => <i key={t} style={{ '--miejsce': pokaz.naSuwaku(t) }} />)}
    </div>
  );
}

export const Tempo = ({ pokaz }: { pokaz: Pokaz }) => (
  <Dymek tresc="Ruch jest policzony, a kształt odłamków przykładowy.">
    <span className={css.podpis}>{`do ${pokaz.zwolnienie} razy wolniej`}</span>
  </Dymek>
);
export const ZdaniePodBelka = ({ zdanie }: { zdanie: string }) => <div className={css.odtwarzacz}><Zdanie tekst={zdanie} onZgadnij={undefined} /></div>;

function Zdanie({ tekst, onZgadnij }: { tekst: string; onZgadnij: (() => void) | undefined }) {
  return (
    <div className={css.zdanie}>
      <p>{tekst}</p>
      {onZgadnij ? <Przycisk znak={MapPin} onClick={onZgadnij}>Zgadnij, gdzie</Przycisk> : null}
    </div>
  );
}

const STANY = [{ wartosc: '0', etykieta: 'Przed' }, { wartosc: '1', etykieta: 'Pęka' }, { wartosc: '2', etykieta: 'Po' }] as const;

/** Kto poprosił system o mniej ruchu, dostaje trzy nieruchome obrazy tej samej historii. */
function TrzyStany({ pokaz, nazwa, tekst, onZgadnij }: Pick<Props, 'pokaz' | 'nazwa' | 'onZgadnij'> & { tekst: string }) {
  const chwile = trzyChwile(pokaz.przebieg);
  const { wartosc: biezacy } = wymagane(STANY[chwile.reduce((n, t, i) => (Math.abs(t - pokaz.t) < Math.abs(wymagane(chwile[n], 'chwila') - pokaz.t) ? i : n), 0)], 'chwila');
  return (
    <div className={css.odtwarzacz}>
      <Zdanie tekst={tekst} onZgadnij={biezacy === '2' ? onZgadnij : undefined} />
      <div className={css.stany}>
        <Segmenty nazwa={nazwa} wartosc={biezacy} opcje={STANY} onZmiana={(n) => pokaz.ustaw(wymagane(chwile[Number(n)], 'chwila'))} />
      </div>
    </div>
  );
}

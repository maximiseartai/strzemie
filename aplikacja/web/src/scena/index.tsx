/** Belka 3D połączona ze stanem aplikacji: mapa kolorów, przecięcie, ugięcie i przeciąganie. */
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { Toggle } from '@base-ui/react/toggle';
import { Check } from 'lucide-react';
import { zbudujModel, type PolaStanu, type Projekt } from '@strzemie/silnik';
import { useAnaliza, usePrzekroj, useXPrzekroju } from '../stan/analiza.ts';
import { useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { przypnijX, useWidok, wskazX, zaznacz, type IdMapy, type Zaznaczenie } from '../stan/widok.ts';
import { Dymek, Przycisk, Wybor } from '../ui/index.tsx';
import { Bryla } from './Bryla.tsx';
import { dobierzSkaleUgiecia, opisSkali } from './mapy.ts';
import { przesunElement } from './przesuwanie.ts';
import css from './scena.module.css';

const MAPY: readonly { wartosc: IdMapy; etykieta: string }[] = [
  { wartosc: 'wytezenie', etykieta: 'Wytężenie' },
  { wartosc: 'ugiecie', etykieta: 'Ugięcie' },
  { wartosc: 'betonNaprezenia', etykieta: 'Naprężenia w betonie' },
  { wartosc: 'stalNaprezenia', etykieta: 'Naprężenia w stali' },
  { wartosc: 'rysy', etykieta: 'Rysy' },
  { wartosc: 'brak', etykieta: 'Bez kolorów' },
];

export default function Scena() {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  const x = useXPrzekroju();
  const przekroj = usePrzekroj();
  const mapa = useWidok((s) => s.mapa);
  const stan = useWidok((s) => s.stan);
  const ciecie = useWidok((s) => s.ciecie);
  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  const [powiekszone, ustawPowiekszone] = useState(true);

  // Belki bez rozwiązania też nie chowamy: użytkownik ma widzieć, co poprawić.
  const model = useMemo(() => (wynik.ok ? wynik.model : zbudujModel(projekt)), [wynik, projekt]);
  const pola = useMemo(() => (wynik.ok ? wynik.analiza.stany[stan] : polaZerowe(projekt, model.x.length)), [wynik, stan, projekt, model]);
  const skala = useSkalaUgiecia(model, pola);

  return (
    <Bryla
      model={model} pola={pola} mapa={wynik.ok ? mapa : 'brak'} wytezenie={wynik.ok ? wynik.analiza.wytezenia.miarodajne : null}
      skalaUgiecia={powiekszone ? skala : Math.min(skala, 1)} x={x} przeciety={ciecie} przekroj={przekroj}
      {...(wynik.ok ? { reakcje: wynik.analiza.reakcje[stan] } : {})}
      zaznaczenie={zaznaczenie} onWskazX={wskazX} onX={ustawPrzekroj} onZaznacz={zaznacz} onPrzesun={przesun}
    >
      <div className={css.mapa}>
        <Wybor nazwa="Kolory na belce" wartosc={mapa} opcje={MAPY} onZmiana={(m) => useWidok.setState({ mapa: m })} />
      </div>
      <Przelacznik opis="Pokazuje naprężenia wewnątrz belki" wlaczony={ciecie} onZmiana={(c) => useWidok.setState({ ciecie: c })}>Przetnij</Przelacznik>
      <Przelacznik opis={opisSkali(powiekszone ? skala : Math.min(skala, 1))} wlaczony={powiekszone} onZmiana={ustawPowiekszone}>
        Ugięcie ×{skala.toLocaleString('pl-PL')}
      </Przelacznik>
    </Bryla>
  );
}

function Przelacznik({ opis, wlaczony, onZmiana, children }: { opis: string; wlaczony: boolean; onZmiana: (w: boolean) => void; children: ReactNode }) {
  return (
    <Dymek tresc={opis}>
      <Toggle pressed={wlaczony} onPressedChange={onZmiana} render={<Przycisk />} nativeButton>
        <span className={css.ptaszek} aria-hidden><Check size={11} strokeWidth={3.5} /></span>
        <span>{children}</span>
      </Toggle>
    </Dymek>
  );
}

function ustawPrzekroj(x: number): void {
  przypnijX(x);
  wskazX(null);
}

function przesun(z: Zaznaczenie, x: number, koniec: boolean): void {
  zmienProjekt((p) => przesunElement(p, z, x), `przesun:${z.id}`);
  zaznacz(z);
  if (koniec) zakonczGest();
}

function useSkalaUgiecia(model: Parameters<typeof dobierzSkaleUgiecia>[0], pola: PolaStanu): number {
  const poprzednia = useRef<number | null>(null);
  return useMemo(() => {
    const najwieksze = pola.ugiecie.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    poprzednia.current = dobierzSkaleUgiecia(model, najwieksze, poprzednia.current);
    return poprzednia.current;
  }, [model, pola]);
}

function polaZerowe(projekt: Projekt, n: number): PolaStanu {
  const zero = new Float64Array(n);
  return {
    sily: { M: zero, V: zero, T: zero }, krzywizna: zero, ugiecie: zero, zarysowany: new Uint8Array(n),
    sigmaBetonuGora: zero, sigmaBetonuDol: zero, sigmaPretow: projekt.zbrojenie.prety.map(() => zero),
    sigmaStrzemion: zero, rysa: zero, rozstawRys: zero, rozstawRysSkosnych: zero, rysaSkosna: zero, yOsi: zero.map(() => Number.NaN), katSkrecenia: zero,
  };
}

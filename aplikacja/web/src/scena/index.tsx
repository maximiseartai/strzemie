/** Belka 3D połączona ze stanem aplikacji: mapa kolorów, przecięcie, ugięcie i przeciąganie. */
import { useMemo, useRef, useState } from 'react';
import { zbudujModel, type PolaStanu, type Projekt } from '@strzemie/silnik';
import { useAnaliza, usePrzekroj, useXPrzekroju } from '../stan/analiza.ts';
import { useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { otworzElement, otworzPrzekroj, TELEFON, useWidok, wskazX, zaznacz, type Zaznaczenie } from '../stan/widok.ts';
import { useZapytanie } from '../ui/kursor.tsx';
import { Bryla } from './Bryla.tsx';
import { dobierzSkaleUgiecia } from './mapy.ts';
import { przesunElement } from './przesuwanie.ts';
import { Ustawienia } from './Ustawienia.tsx';

export default function Scena({ zaslonietePrawo, zaslonietyDol }: { zaslonietePrawo: number; zaslonietyDol: number }) {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  const x = useXPrzekroju();
  const przekroj = usePrzekroj();
  const mapa = useWidok((s) => s.mapa);
  const stan = useWidok((s) => s.stan);
  const ciecie = useWidok((s) => s.ciecie);
  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  const telefon = useZapytanie(TELEFON);
  const [powiekszone, ustawPowiekszone] = useState(true);
  const zaslonieta = useMemo(() => ({ prawo: zaslonietePrawo, dol: zaslonietyDol }), [zaslonietePrawo, zaslonietyDol]);

  // Belki bez rozwiązania też nie chowamy: użytkownik ma widzieć, co poprawić.
  const model = useMemo(() => (wynik.ok ? wynik.model : zbudujModel(projekt)), [wynik, projekt]);
  const pola = useMemo(() => (wynik.ok ? wynik.analiza.stany[stan] : polaZerowe(projekt, model.x.length)), [wynik, stan, projekt, model]);
  const skala = useSkalaUgiecia(model, pola);

  // Na telefonie pręt jest cieńszy niż palec. Dotknięcie belki otwiera więc przekrój, a dopiero w nim wybiera się pręt.
  const klik = (z: Zaznaczenie | null) => {
    if (z && !(telefon && (z.rodzaj === 'prety' || z.rodzaj === 'strzemiona'))) otworzElement(z);
    else zaznacz(z);
  };

  return (
    <Bryla
      model={model} pola={pola} mapa={wynik.ok ? mapa : 'brak'} wytezenie={wynik.ok ? wynik.analiza.wytezenia.miarodajne : null}
      skalaUgiecia={powiekszone ? skala : Math.min(skala, 1)} x={x} przeciety={ciecie} przekroj={przekroj}
      {...(wynik.ok ? { reakcje: wynik.analiza.reakcje[stan], onX: otworzPrzekroj } : {})}
      zaznaczenie={zaznaczenie} onWskazX={wskazX} onZaznacz={klik} onFokus={zaznacz} onPrzesun={przesun}
      zaslonieta={zaslonieta}
      sterowanie={wynik.ok ? (ustawKamere) => (
        <Ustawienia mapa={mapa} skala={skala} powiekszone={powiekszone} onPowiekszone={ustawPowiekszone} ustawKamere={ustawKamere} />
      ) : undefined}
    />
  );
}

function przesun(z: Zaznaczenie, x: number, koniec: boolean): void {
  zmienProjekt((p) => przesunElement(p, z, x), `przesun:${z.id}`);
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
    sigmaStrzemion: zero, rysa: zero, rozstawRys: zero, rysaSkosna: zero, rozstawRysSkosnych: zero, yOsi: zero.map(() => Number.NaN), katSkrecenia: zero,
  };
}

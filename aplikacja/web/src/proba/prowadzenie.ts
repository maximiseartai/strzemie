/** Wszystko, co można zrobić z próbą: przyciskiem, suwakiem, na wykresie, przy przystanku i z klawiatury. */
import type { KeyboardEvent } from 'react';
import { chwilePekania, koniecOsi, type Pokaz } from '../stan/pokaz.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import type { Przystanek } from './zdarzenia.ts';

export type Stan = 'poczatek' | 'gra' | 'stoi' | 'peka' | 'koniec';

export const stanProby = (p: Pokaz): Stan => (p.gra ? 'gra' : p.t <= -p.dojscie.czas ? 'poczatek' : p.t < 0 ? 'stoi' : p.t < p.przebieg.czas ? 'peka' : 'koniec');

export type Prowadzenie = ReturnType<typeof prowadzenie>;

export function prowadzenie(pokaz: Pokaz, przystanki: readonly Przystanek[]) {
  const { proba: { mnoznikGraniczny: mGr }, dojscie, przebieg } = pokaz;
  /** Chwila, w której obciążenie jest tyle razy większe niż w projekcie. Od niszczącego w górę belka już pęka. */
  const chwila = (mnoznik: number) => pokaz.chwilaObciazenia(mnoznik / mGr);
  /** Tuż za zdarzeniem, żeby było je już widać. */
  const tuzPo = (mnoznik: number) => chwila(Math.min(1.002 * mnoznik, 0.9999 * mGr));
  const poczatek = -dojscie.czas;
  const poKolei = [
    poczatek, ...[...przystanki.slice(0, -1).map((p) => tuzPo(p.mnoznik)), ...(mGr > 1 ? [chwila(1)] : [])].sort((a, b) => a - b),
    ...chwilePekania(przebieg), przebieg.czas,
  ];
  const nastepna = () => poKolei.find((t) => t > pokaz.t + 1e-3) ?? przebieg.czas;
  /** Film albo, dla kogoś, kto poprosił system o mniej ruchu, od razu jego ostatnia klatka. */
  const pokazPekanie = () => (mniejRuchu() ? pokaz.ustaw(przebieg.czas) : pokaz.graj());
  /** Od razu podane obciążenie, na przykład to z projektu. Jeżeli belka go nie unosi, widać, jak pęka. */
  const idzNa = (mnoznik: number): void => {
    pokaz.ustaw(chwila(mnoznik));
    if (pokaz.t >= 0) pokazPekanie();
  };
  let zCalejBelki = false;
  /** Kto poprosił o mniej ruchu, tym samym przyciskiem przechodzi do następnego przystanku. */
  const przycisk = (): void => {
    if (pokaz.gra) pokaz.stoj();
    else if (!mniejRuchu()) pokaz.graj();
    else if (pokaz.t >= przebieg.czas) pokaz.ustaw(poczatek);
    else pokaz.ustaw(nastepna() < 0 ? nastepna() : przebieg.czas);
  };
  return {
    koniecOsi: koniecOsi(pokaz.proba),
    przycisk,
    /** Suwak i wykres robią to samo: chwycenie zatrzymuje, a kto dociągnął obciążenie do końca i puścił, widzi, jak belka pęka. */
    chwyc(): void {
      zCalejBelki = pokaz.t < 0;
      pokaz.stoj();
    },
    prowadz: (mnoznik: number) => pokaz.ustaw(chwila(mnoznik)),
    pusc(): void {
      if (zCalejBelki && pokaz.t >= 0) pokazPekanie();
      zCalejBelki = false;
    },
    idzDo: (p: Przystanek) => (p.rodzaj === 'pekniecie' ? idzNa(p.mnoznik) : pokaz.ustaw(tuzPo(p.mnoznik))),
    idzNa,
    klawisz(e: KeyboardEvent): void {
      if (e.key === ' ') przycisk();
      else if (e.key === 'ArrowRight') pokaz.ustaw(nastepna());
      else if (e.key === 'ArrowLeft') pokaz.ustaw(poKolei.findLast((t) => t < pokaz.t - 1e-3) ?? poczatek);
      else return;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}

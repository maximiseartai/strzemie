import { zakotwieniePretowSlupa } from '@strzemie/silnik';
import type { DaneStopy, WynikStopy } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { Tok } from '../obliczenia/Slad.tsx';
import { SKAD_PRETY_SLUPA } from './slowa.ts';
import css from './obliczenia.module.css';

export function PretySlupaWStopie({ dane, wynik: { polaczenie: { slup, skadPrety } }, nauka }: { dane: DaneStopy; wynik: WynikStopy; nauka: boolean }) {
  return zakotwieniePretowSlupa(dane, slup).map((w) => (
    <section key={w.srednica} className={css.czesc}>
      <h4>Pręty słupa ⌀{liczba(w.srednica, 'wymiar')} w stopie</h4>
      <p>Pręty stoją na siatce: {zJednostka(w.naProsto, 'wymiar')} prosto, {zJednostka(w.ramie, 'wymiar')} zagięcia i {zJednostka(w.zaklad, 'wymiar')} zakładu ze słupem. {SKAD_PRETY_SLUPA[skadPrety]}</p>
      <Tok kroki={w.kroki} nauka={nauka} />
    </section>
  ));
}

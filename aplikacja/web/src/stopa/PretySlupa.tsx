import { zakotwieniePretowSlupa } from '@strzemie/silnik';
import type { DaneStopy } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { Tok } from '../obliczenia/Slad.tsx';
import { useUklad } from '../stan/uklad.ts';
import { slupNadStopa } from './slup-nad-stopa.ts';
import { PRZYKLADOWY_SLUP } from './slowa.ts';
import css from './obliczenia.module.css';

export function PretySlupaWStopie({ dane, nauka }: { dane: DaneStopy; nauka: boolean }) {
  const slup = slupNadStopa(useUklad());

  if (!slup) return null;

  return zakotwieniePretowSlupa(dane, slup).map((w) => (
    <section key={w.srednica} className={css.czesc}>
      <h4>Pręty słupa ⌀{liczba(w.srednica, 'wymiar')} w stopie</h4>
      <p>Pręty stoją na siatce: {zJednostka(w.naProsto, 'wymiar')} prosto, {zJednostka(w.ramie, 'wymiar')} zagięcia i {zJednostka(w.zaklad, 'wymiar')} zakładu ze słupem.{slup.przyklad ? ` ${PRZYKLADOWY_SLUP}` : ''}</p>
      <Tok kroki={w.kroki} nauka={nauka} />
    </section>
  ));
}

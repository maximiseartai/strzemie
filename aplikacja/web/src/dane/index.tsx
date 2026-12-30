/** Dane belki: pięć wierszy z bieżącą wartością. Otwarta jest najwyżej jedna grupa. */
import type { ComponentType, KeyboardEvent } from 'react';
import { cofnij, useProjekt } from '../stan/projekt.ts';
import { otworz, useWidok, type GrupaDanych } from '../stan/widok.ts';
import Belka from './Belka.tsx';
import Materialy from './Materialy.tsx';
import Obciazenia from './Obciazenia.tsx';
import Przekroj from './Przekroj.tsx';
import Zbrojenie from './Zbrojenie.tsx';
import { NAZWA_GRUPY, STRESZCZENIE } from './opisy.ts';
import { DostawcaUwag, Grupa, Uwagi } from './pola.tsx';
import css from './dane.module.css';

const GRUPY: readonly [GrupaDanych, ComponentType][] = [
  ['belka', Belka], ['przekroj', Przekroj], ['materialy', Materialy], ['zbrojenie', Zbrojenie], ['obciazenia', Obciazenia],
];

export default function Dane() {
  const otwarte = useWidok((s) => s.otwarte);
  return (
    <DostawcaUwag>
      <section className={css.panel} aria-label="Dane belki" data-otwarte={(otwarte !== null && otwarte !== 'warunki') || undefined} onKeyDown={klawiszPola}>
        {GRUPY.map(([id, Tresc]) => <GrupaZeStreszczeniem key={id} id={id} Tresc={Tresc} otwarta={otwarte === id} />)}
        <Uwagi miejsce="" />
      </section>
    </DostawcaUwag>
  );
}

function GrupaZeStreszczeniem({ id, Tresc, otwarta }: { id: GrupaDanych; Tresc: ComponentType; otwarta: boolean }) {
  const streszczenie = useProjekt((s) => STRESZCZENIE[id](s.projekt));
  return (
    <Grupa id={id} nazwa={NAZWA_GRUPY[id]} streszczenie={streszczenie} otwarta={otwarta} onZmiana={(o) => otworz(o ? id : null)}>
      <Tresc />
    </Grupa>
  );
}

/** Enter zatwierdza wpisaną wartość, Esc przywraca poprzednią. */
function klawiszPola(e: KeyboardEvent<HTMLElement>): void {
  if (!(e.target instanceof HTMLInputElement) || e.target.type === 'checkbox') return;
  if (e.key === 'Escape' && useProjekt.getState().gest !== null) cofnij();
  if (e.key === 'Enter' || e.key === 'Escape') {
    e.preventDefault();
    e.target.blur();
  }
}

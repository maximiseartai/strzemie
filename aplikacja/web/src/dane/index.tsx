/** Dane belki: pięć wierszy z bieżącą wartością. Otwarta jest najwyżej jedna grupa. */
import type { ComponentType, KeyboardEvent } from 'react';
import { cofnij, useProjekt } from '../stan/projekt.ts';
import { otworz, useWidok, type GrupaDanych } from '../stan/widok.ts';
import { pilnujStropow } from '../strop/edycja.ts';
import Belka from './Belka.tsx';
import Materialy from './Materialy.tsx';
import Obciazenia from './Obciazenia.tsx';
import { Pozar } from './Pozar.tsx';
import Przekroj from './Przekroj.tsx';
import Zbrojenie from './Zbrojenie.tsx';
import { dalej, KOLEJNOSC, useKlawiszeGrup } from './klawiatura.ts';
import { NAZWA_GRUPY, STRESZCZENIE } from './opisy.ts';
import { DostawcaUwag, Grupa, Uwagi } from './pola.tsx';
import css from './dane.module.css';

const TRESC: Record<GrupaDanych, ComponentType> = { belka: Belka, przekroj: Przekroj, materialy: Materialy, zbrojenie: Zbrojenie, obciazenia: Obciazenia };

pilnujStropow();

export default function Dane() {
  const otwarte = useWidok((s) => s.otwarte);
  useKlawiszeGrup();
  return (
    <DostawcaUwag>
      <section className={css.panel} aria-label="Dane belki" data-otwarte={(otwarte !== null && otwarte !== 'warunki') || undefined} onKeyDown={klawiszPola} onKeyDownCapture={enterNaLiscie}>
        {KOLEJNOSC.map((id) => <GrupaZeStreszczeniem key={id} id={id} Tresc={TRESC[id]} otwarta={otwarte === id} />)}
        <Pozar />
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

/** Enter zatwierdza wpisaną wartość i prowadzi do następnego pola, Esc przywraca poprzednią. */
function klawiszPola(e: KeyboardEvent<HTMLElement>): void {
  if (!(e.target instanceof HTMLInputElement) || e.target.type === 'checkbox') return;
  if (e.key === 'Enter') {
    e.preventDefault();
    dalej(e.target);
  } else if (e.key === 'Escape') {
    if (useProjekt.getState().gest !== null) cofnij();
    e.preventDefault();
    e.target.blur();
  }
}

/** Na zwiniętej liście Enter też prowadzi dalej, bo wartość wybiera się literami. Listę rozwija spacja albo strzałka. */
function enterNaLiscie(e: KeyboardEvent<HTMLElement>): void {
  const lista = e.key === 'Enter' && e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[role="combobox"][aria-expanded="false"]') : null;
  if (!lista || !e.currentTarget.contains(lista)) return;
  e.preventDefault();
  e.stopPropagation();
  dalej(lista);
}

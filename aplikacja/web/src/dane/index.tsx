/** Dane belki: pięć wierszy z bieżącą wartością. Otwarta jest najwyżej jedna grupa. */
import type { ComponentType, KeyboardEvent } from 'react';
import { zJednostka } from '../format.ts';
import { cofnij, useProjekt } from '../stan/projekt.ts';
import { useUklad, zamknijPret, type InnaGrupa } from '../stan/uklad.ts';
import { otworz, useWidok, type GrupaDanych } from '../stan/widok.ts';
import { jestZRamy } from '@strzemie/edycja/z-ramy';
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
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakKonstrukcji } from '../ui/znaki.tsx';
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
  const inna = useUklad((s) => (s.pret ? (s.pret.grupy ?? Z_RAMY)[id] : undefined));
  const streszczenie = useProjekt((s) => (inna?.streszczenie ?? STRESZCZENIE[id])(s.projekt));
  const Pola = inna?.Tresc ?? Tresc;
  return (
    <Grupa id={id} nazwa={NAZWA_GRUPY[id]} streszczenie={streszczenie} otwarta={otwarta} onZmiana={(o) => otworz(o ? id : null)}>
      <Pola />
    </Grupa>
  );
}

/** Długość i podpory pręta należą do rysunku konstrukcji, a jego obciążenia tylko częściowo. */
const Z_RAMY: Partial<Record<GrupaDanych, InnaGrupa>> = {
  belka: { streszczenie: (p) => `${zJednostka(p.belka.dlugosc, 'polozenie')}, z ramy`, Tresc: Rozmiar },
  obciazenia: { streszczenie: ({ obciazenia }) => { const swoje = obciazenia.filter((o) => !jestZRamy(o)).length; return swoje > 0 ? `${swoje} i siły z ramy` : 'siły z ramy'; } },
};

function Rozmiar() {
  return (
    <>
      <p>Długość i podpory tego pręta wynikają z rysunku konstrukcji.</p>
      <Przyciski><Przycisk znak={ZnakKonstrukcji} onClick={zamknijPret}>Zmień na rysunku</Przycisk></Przyciski>
    </>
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

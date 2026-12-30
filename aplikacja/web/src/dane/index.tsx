/** Panel danych belki. Każda grupa subskrybuje tylko swój wycinek projektu. */
import { useEffect, useState, type ComponentType, type KeyboardEvent } from 'react';
import { cofnij, useProjekt } from '../stan/projekt.ts';
import { useWidok, type Zaznaczenie } from '../stan/widok.ts';
import Belka from './Belka.tsx';
import Materialy from './Materialy.tsx';
import Obciazenia from './Obciazenia.tsx';
import Przekroj from './Przekroj.tsx';
import Zalozenia from './Zalozenia.tsx';
import Zbrojenie from './Zbrojenie.tsx';
import { NAZWA_GRUPY, STRESZCZENIE } from './opisy.ts';
import { DostawcaUwag, Grupa, Uwagi } from './pola.tsx';
import type { IdGrupy } from './uwagi.ts';
import css from './dane.module.css';

const GRUPY: readonly [IdGrupy, ComponentType][] = [
  ['belka', Belka], ['przekroj', Przekroj], ['materialy', Materialy],
  ['zbrojenie', Zbrojenie], ['obciazenia', Obciazenia], ['zalozenia', Zalozenia],
];

const GRUPA_ELEMENTU: Record<Zaznaczenie['rodzaj'], IdGrupy> = {
  podpora: 'belka', prety: 'zbrojenie', strzemiona: 'zbrojenie', obciazenie: 'obciazenia',
};

export default function Dane() {
  return (
    <DostawcaUwag>
      <div className={css.panel} onKeyDown={klawiszPola}>
        <Uwagi miejsce="" />
        <Grupy />
      </div>
    </DostawcaUwag>
  );
}

function Grupy() {
  const [otwarte, ustaw] = useState<ReadonlySet<IdGrupy>>(() => new Set<IdGrupy>(['belka', 'przekroj', 'zbrojenie', 'obciazenia']));
  const przelacz = (id: IdGrupy, otwarta: boolean) => ustaw((s) => {
    const nowe = new Set(s);
    if (otwarta) nowe.add(id);
    else nowe.delete(id);
    return nowe;
  });
  const zaznaczenie = useWidok((s) => s.zaznaczenie);
  useEffect(() => {
    if (zaznaczenie) przelacz(GRUPA_ELEMENTU[zaznaczenie.rodzaj], true);
  }, [zaznaczenie]);
  return GRUPY.map(([id, Tresc]) => (
    <GrupaZeStreszczeniem key={id} id={id} Tresc={Tresc} otwarta={otwarte.has(id)} onZmiana={(o) => przelacz(id, o)} />
  ));
}

function GrupaZeStreszczeniem({ id, Tresc, otwarta, onZmiana }: {
  id: IdGrupy; Tresc: ComponentType; otwarta: boolean; onZmiana: (otwarta: boolean) => void;
}) {
  const streszczenie = useProjekt((s) => STRESZCZENIE[id](s.projekt));
  return (
    <Grupa id={id} nazwa={NAZWA_GRUPY[id]} streszczenie={streszczenie} otwarta={otwarta} onZmiana={onZmiana}>
      <Tresc />
    </Grupa>
  );
}

/** Enter zatwierdza wpisaną wartość, Esc przywraca poprzednią. */
function klawiszPola(e: KeyboardEvent<HTMLElement>): void {
  if (!(e.target instanceof HTMLInputElement) || e.target.type === 'checkbox') return;
  if (e.key === 'Escape' && useProjekt.getState().gest !== null) cofnij();
  if (e.key === 'Enter' || e.key === 'Escape') e.target.blur();
}

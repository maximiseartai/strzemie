/** Zakładka „Norma”: rzeczy, których początkujący nie potrzebuje. Stany obciążeń, współczynniki i dane do arkusza. */
import { Download, ListChecks } from 'lucide-react';
import type { IdStanu, Sprawdzenie } from '@strzemie/silnik';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik } from '../api/zapis.ts';
import Zalozenia from '../dane/Zalozenia.tsx';
import { odmiana } from '../dane/opisy.ts';
import { DostawcaUwag, PoleWyboru } from '../dane/pola.tsx';
import { csvBelki, type Odmiana } from '@strzemie/edycja/csv-belki';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { pokazObliczenia, useWidok } from '../stan/widok.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { WierszPrzejscia } from '../ui/przejscia.tsx';
import { NAZWA_SKUTKU } from '../wykresy/serie.ts';
import css from './norma.module.css';

const STANY: readonly { wartosc: IdStanu; etykieta: string; opis: string }[] = [
  { wartosc: 'teraz', etykieta: 'Jak położone', opis: 'bez współczynników' },
  { wartosc: 'sgn', etykieta: 'Obliczeniowe', opis: 'do porównania z nośnością' },
  { wartosc: 'charakterystyczna', etykieta: 'Charakterystyczne', opis: 'największe w użytkowaniu' },
  { wartosc: 'quasiStala', etykieta: 'Quasi-stałe', opis: 'przez większość czasu' },
];

export default function Norma() {
  const wynik = useAnaliza();
  const stan = useWidok((s) => s.stan);
  const projekt = useProjekt((s) => s.projekt);
  const zapisz = (o: Odmiana) => {
    if (wynik.ok) pobierzPlik(csvBelki(projekt, wynik.analiza, stan, o), 'text/csv;charset=utf-8', nazwaPliku(`${projekt.nazwa}, ${NAZWA_SKUTKU[stan]}${o === 'kropka' ? ', kropka' : ''}`, 'csv'));
  };
  return (
    <DostawcaUwag>
      <div className={css.norma}>
        <PoleWyboru nazwa="Pokazuj obciążenia" wartosc={stan} opcje={STANY} onZmiana={(s) => useWidok.setState({ stan: s })} />
        {wynik.ok ? <Konstrukcyjne sprawdzenia={wynik.analiza.sprawdzenia} /> : null}
        <Zalozenia />
        {wynik.ok ? (
          <>
            <h3>Tabela wyników</h3>
            <Przyciski>
              <Przycisk znak={Download} onClick={() => zapisz('excel')}>Do polskiego Excela</Przycisk>
              <Przycisk znak={Download} onClick={() => zapisz('kropka')}>CSV z kropką</Przycisk>
            </Przyciski>
          </>
        ) : null}
      </div>
    </DostawcaUwag>
  );
}

function Konstrukcyjne({ sprawdzenia }: { sprawdzenia: readonly Sprawdzenie[] }) {
  const lista = sprawdzenia.filter((s) => s.grupa === 'konstrukcja' && s.status !== 'nieDotyczy');
  const zle = lista.filter((s) => s.status === 'przekroczone').length;
  const [najgorszy] = lista.toSorted((a, b) => Number(b.status === 'przekroczone') - Number(a.status === 'przekroczone') || b.wytezenie - a.wytezenie);
  if (!najgorszy) return null;
  return (
    <div className={css.przejscie}>
      <WierszPrzejscia
        znak={ListChecks} nazwa="Warunki konstrukcyjne" onClick={() => pokazObliczenia(najgorszy.id)}
        stan={zle === 0 ? 'spełnione' : `${zle} ${odmiana(zle, 'przekroczony', 'przekroczone', 'przekroczonych')}`}
      />
    </div>
  );
}

import { Fragment, useState } from 'react';
import type { ZnaczenieRownania } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { KrokMetody } from './Krok.tsx';
import { zPlusem } from './KrokiSil.tsx';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export interface RownanieZeZnaczeniem extends ZnaczenieRownania {
  symbole: readonly string[];
  niewiadome: readonly string[];
  prawa: string;
  wartosci: readonly string[];
}

const ZASADA = {
  sily: 'Każde równanie dotyczy jednej zdjętej więzi i mówi, że to miejsce rusza się tak samo jak w prawdziwym układzie. To warunek zgodności przemieszczeń.',
  przemieszczenia: 'Każde równanie dotyczy jednej dodanej blokady i mówi, że naprawdę niczego ona nie trzyma. To warunek równowagi. W każdym stanie rusza się jedna blokada, a pozostałe stoją.',
};

export const krokZnaczenia = (metoda: keyof typeof ZASADA, rownania: readonly RownanieZeZnaczeniem[], czeka?: string): KrokMetody => ({
  id: 'znaczenie', tytul: 'Co mówi równanie', czeka, tresc: czeka ? null : <Znaczenie zasada={ZASADA[metoda]} rownania={rownania} />,
});

function Znaczenie({ zasada, rownania }: { zasada: string; rownania: readonly RownanieZeZnaczeniem[] }) {
  const [nr, ustawNr] = useState(0);
  const wybrane = Math.min(nr, rownania.length - 1);
  const { zdanie, wyrazy, symbole, niewiadome, prawa, wartosci } = wymagane(rownania[wybrane], 'równanie');
  const niezerowe = wyrazy.flatMap((q, i) => (q.wartosc === 0 ? [] : [`${wymagane(symbole[i], 'symbol')}${q.stan === null ? '' : wymagane(niewiadome[q.stan], 'niewiadoma')}`]));

  return (
    <>
      <p>{zasada}</p>
      {rownania.length > 1 ? (
        <div className={css.pary} role="group" aria-label="Równanie do wyjaśnienia">
          {rownania.map((_, i) => <button key={i} type="button" aria-pressed={i === wybrane} onClick={() => ustawNr(i)}>Równanie {i + 1}</button>)}
        </div>
      ) : null}
      <Wzor tex={`${zPlusem(niezerowe)} = ${prawa}`} />
      <p className={css.zdanieRownania}>{zdanie}</p>
      <dl className={css.znaczenie}>
        {wyrazy.map((q, i) => <Fragment key={symbole[i]}><dt><Wzor tex={`${wymagane(symbole[i], 'symbol')} = ${wymagane(wartosci[i], 'wartość')}`} /></dt><dd>{q.zdanie}</dd></Fragment>)}
      </dl>
    </>
  );
}

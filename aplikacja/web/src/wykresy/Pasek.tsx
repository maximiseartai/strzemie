/** Jeden wybrany wykres pod bryłą, na wspólnej osi x. */
import { useMemo } from 'react';
import type { Analiza, Projekt } from '@strzemie/silnik';
import { useOsX } from '../os-x.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok, type WielkoscWykresu } from '../stan/widok.ts';
import { Segmenty } from '../ui/index.tsx';
import { PoleKursora } from './index.tsx';
import { miejscaCharakterystyczne } from './miejsca.ts';
import { Os } from './Os.tsx';
import { daneWykresu, najwiekszyBezwzglednie, WIELKOSCI } from './serie.ts';
import { Wykres } from './Wykres.tsx';
import css from './wykresy.module.css';

/** Te same nazwy co na kafelkach wykorzystania. */
const NAZWY: Record<WielkoscWykresu, string> = { M: 'Zginanie', V: 'Ścinanie', T: 'Skręcanie', ugiecie: 'Ugięcie' };
const OPCJE = (Object.keys(NAZWY) as WielkoscWykresu[]).map((w) => ({
  wartosc: w, etykieta: NAZWY[w], opis: `${WIELKOSCI[w].nazwa}. ${WIELKOSCI[w].umowa}`,
}));

export default function Pasek() {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  return wynik.ok ? <div className={css.pasek}><WykresPaska projekt={projekt} analiza={wynik.analiza} /></div> : null;
}

function WykresPaska({ projekt, analiza }: { projekt: Projekt; analiza: Analiza }) {
  const os = useOsX();
  const wielkosc = useWidok((s) => s.pasek);
  const stan = useWidok((s) => s.stan);
  const dane = useMemo(() => daneWykresu(wielkosc, analiza, stan), [wielkosc, analiza, stan]);
  const miejsca = useMemo(() => miejscaCharakterystyczne(projekt, [dane]).map((m) => m.x), [projekt, dane]);
  const podpory = useMemo(() => projekt.belka.podpory.map((p) => p.x), [projekt.belka.podpory]);
  return (
    <PoleKursora dane={[dane]} miejsca={miejsca} maksimum={() => najwiekszyBezwzglednie(dane)}>
      <Wykres
        key={wielkosc} dane={dane} os={os} wysokosc={68} podpory={podpory}
        tytul={(
          // Klik w przełącznik nie może przypiąć kursora pod nim.
          <div className={css.wybor} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            <Segmenty nazwa="Wykres pod belką" wartosc={wielkosc} opcje={OPCJE} onZmiana={(w) => useWidok.setState({ pasek: w })} />
          </div>
        )}
      />
      <Os os={os} wysokosc={20} />
    </PoleKursora>
  );
}

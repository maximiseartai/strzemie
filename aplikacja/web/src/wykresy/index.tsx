/** Wykresy M, V, T i ugięcia jeden pod drugim, na tej samej osi x co schemat. */
import { useMemo, useRef, useState } from 'react';
import type { Analiza, Projekt } from '@strzemie/silnik';
import { Table2 } from 'lucide-react';
import { zJednostka } from '../format.ts';
import { useOsX } from '../os-x.ts';
import { useAnaliza, useRzut } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk, Pusto } from '../ui/index.tsx';
import { Kursor, useWskazywanie } from '../ui/kursor.tsx';
import { miejscaCharakterystyczne } from './miejsca.ts';
import { Os } from './Os.tsx';
import { reakcjePodpor, stanReakcji } from './reakcje.ts';
import { daneWykresu, najwiekszyBezwzglednie, NAZWA_SKUTKU, wartosciW, wielkosciWykresow, type DaneWykresu } from './serie.ts';
import { Tabela } from './Tabela.tsx';
import { Wykres } from './Wykres.tsx';
import { rozdzielWysokosc, WYS_OSI } from './wysokosci.ts';
import css from './wykresy.module.css';
import { ZnakWykresow } from '../ui/znaki.tsx';

/** `miejsce` to wysokość okna pod schematem, px. */
export default function Wykresy({ miejsce }: { miejsce: number }) {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  if (!wynik.ok) return <Pusto>Najpierw popraw belkę.</Pusto>;
  return <Zestaw projekt={projekt} analiza={wynik.analiza} miejsce={miejsce} />;
}

function Zestaw({ projekt, analiza, miejsce }: { projekt: Projekt; analiza: Analiza; miejsce: number }) {
  const os = useOsX();
  const stan = useWidok((s) => s.stan);
  const [tabela, ustawTabele] = useState(false);
  const rzut = useRzut();
  const wielkosci = wielkosciWykresow(analiza, stan, rzut).join();
  const dane = useMemo(() => wielkosciWykresow(analiza, stan, rzut).map((w) => daneWykresu(w, analiza, stan, rzut)), [analiza, stan, rzut]);
  const miejsca = useMemo(() => miejscaCharakterystyczne(projekt, dane), [projekt, dane]);
  const podpory = useMemo(() => projekt.belka.podpory.map((p) => p.x), [projekt.belka.podpory]);
  const wysokosci = useMemo(() => rozdzielWysokosc(miejsce, dane.map((d) => d.wielkosc)), [miejsce, wielkosci]);

  // Przycisk leży na polu kursora, które przechwytuje wskaźnik i zabrałoby mu kliknięcie.
  const przelacznik = <Przycisk znak={tabela ? ZnakWykresow : Table2} onPointerDown={(e) => e.stopPropagation()} onClick={() => ustawTabele(!tabela)}>{tabela ? 'Wykresy' : 'Tabela'}</Przycisk>;
  if (tabela) {
    return (
      <div className={css.zestaw}>
        <Tabela
          L={os.L} dane={dane} miejsca={miejsca} powrot={przelacznik}
          reakcje={reakcjePodpor(projekt, analiza, stanReakcji(stan))} odCzego={NAZWA_SKUTKU[stanReakcji(stan)]}
        />
      </div>
    );
  }
  return (
    <div className={css.zestaw}>
      <PoleKursora dane={dane} miejsca={miejsca.map((m) => m.x)} maksimum={() => najwiekszyBezwzglednie(dane[0]!)}>
        {dane.map((d, i) => (
          <Wykres
            key={`${rzut}:${d.wielkosc}`} dane={d} os={os} wysokosc={wysokosci[d.wielkosc]} podpory={podpory}
            dodatek={i === 0 ? przelacznik : null}
          />
        ))}
        <Os os={os} wysokosc={WYS_OSI} />
      </PoleKursora>
    </div>
  );
}

interface PropsPola {
  dane: readonly DaneWykresu[];
  miejsca: readonly number[];
  maksimum: () => number | null;
  children: React.ReactNode;
}

/** Obszar, w którym mysz, palec i klawisze przesuwają wspólny kursor. */
function PoleKursora({ dane, miejsca, maksimum, children }: PropsPola) {
  const os = useOsX();
  const obszar = useRef<HTMLDivElement>(null);
  const znacznik = useRef<HTMLDivElement>(null);
  const wskazywanie = useWskazywanie(os, obszar, miejsca, znacznik);
  const opis = (x: number) => [
    zJednostka(x, 'polozenie'),
    ...dane.map((d) => `${d.opis.nazwa} ${zJednostka(wartosciW(d.x, d.max, x).prawa, d.opis.format)}`),
  ].join(', ');
  return (
    <div ref={obszar} className={css.pole} {...wskazywanie}>
      {children}
      <Kursor os={os} znacznik={znacznik} opis={opis} maksimum={maksimum} zawszePodpis />
    </div>
  );
}

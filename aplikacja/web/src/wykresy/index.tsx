/** Wykresy M, V, T i ugięcia jeden pod drugim, na tej samej osi x co schemat. */
import { useMemo, useRef, useState } from 'react';
import type { Analiza, Projekt } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { useOsX } from '../os-x.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok, type WielkoscWykresu } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { Kursor, useWskazywanie } from '../ui/kursor.tsx';
import { miejscaCharakterystyczne } from './miejsca.ts';
import { Os } from './Os.tsx';
import { reakcjePodpor, stanReakcji } from './reakcje.ts';
import { daneWykresu, najwiekszyBezwzglednie, NAZWA_SKUTKU, skrecanieWystepuje, wartosciW, WIELKOSCI, type DaneWykresu } from './serie.ts';
import { Tabela } from './Tabela.tsx';
import { Wykres } from './Wykres.tsx';
import { rozdzielWysokosc, WYS_OSI } from './wysokosci.ts';
import css from './wykresy.module.css';

/** `miejsce` to wysokość okna pod schematem, px. */
export default function Wykresy({ miejsce }: { miejsce: number }) {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  if (!wynik.ok) return <p className={css.brak} role="status">Wykresy pojawią się, gdy belka da się policzyć.</p>;
  return <Zestaw projekt={projekt} analiza={wynik.analiza} miejsce={miejsce} />;
}

function Zestaw({ projekt, analiza, miejsce }: { projekt: Projekt; analiza: Analiza; miejsce: number }) {
  const os = useOsX();
  const stan = useWidok((s) => s.stan);
  const [tabela, ustawTabele] = useState(false);
  const zT = skrecanieWystepuje(analiza, stan);
  const dane = useMemo(
    () => (['M', 'V', ...(zT ? ['T'] : []), 'ugiecie'] as WielkoscWykresu[]).map((w) => daneWykresu(w, analiza, stan)),
    [analiza, stan, zT],
  );
  const miejsca = useMemo(() => miejscaCharakterystyczne(projekt, dane), [projekt, dane]);
  const podpory = useMemo(() => projekt.belka.podpory.map((p) => p.x), [projekt.belka.podpory]);
  const wysokosci = useMemo(() => rozdzielWysokosc(miejsce, dane.map((d) => d.wielkosc)), [miejsce, zT]);

  // Przycisk leży na polu kursora, które przechwytuje wskaźnik i zabrałoby mu kliknięcie.
  const przelacznik = <Przycisk onPointerDown={(e) => e.stopPropagation()} onClick={() => ustawTabele(!tabela)}>{tabela ? 'Wykresy' : 'Tabela'}</Przycisk>;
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
            key={d.wielkosc} dane={d} os={os} wysokosc={wysokosci[d.wielkosc]} podpory={podpory}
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
    ...dane.map((d) => `${WIELKOSCI[d.wielkosc].nazwa} ${zJednostka(wartosciW(d.x, d.max, x).prawa, WIELKOSCI[d.wielkosc].format)}`),
  ].join(', ');
  return (
    <div ref={obszar} className={css.pole} {...wskazywanie}>
      {children}
      <Kursor os={os} znacznik={znacznik} opis={opis} maksimum={maksimum} zawszePodpis />
    </div>
  );
}

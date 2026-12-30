/** Wykresy M, V, T i ugięcia jeden pod drugim, na tej samej osi x co schemat. */
import { useMemo, useRef, useState } from 'react';
import { ChartLine, Table2 } from 'lucide-react';
import type { Analiza, Projekt, Uwaga } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { useOsX } from '../os-x.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok, type WielkoscWykresu } from '../stan/widok.ts';
import { Kursor, useWskazywanie, useWysokieOkno } from '../ui/kursor.tsx';
import { miejscaCharakterystyczne } from './miejsca.ts';
import { Os } from './Os.tsx';
import { daneWykresu, najwiekszyBezwzglednie, NAZWA_SKUTKU, skrecanieWystepuje, wartosciW, WIELKOSCI, type DaneWykresu } from './serie.ts';
import { Tabela } from './Tabela.tsx';
import { Wykres } from './Wykres.tsx';
import css from './wykresy.module.css';

/** Wysokości z research/04 7.7: zależą od wysokości okna i od tego, czy belka jest skręcana. */
const WYSOKOSCI = {
  wysokie: { bezT: { M: 176, V: 128, T: 0, ugiecie: 112 }, zT: { M: 152, V: 112, T: 88, ugiecie: 88 }, os: 24 },
  niskie: { bezT: { M: 136, V: 96, T: 0, ugiecie: 88 }, zT: { M: 112, V: 84, T: 72, ugiecie: 72 }, os: 22 },
};

export default function Wykresy() {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);
  if (!wynik.ok) return <BrakWynikow uwagi={wynik.uwagi} />;
  return <Zestaw projekt={projekt} analiza={wynik.analiza} />;
}

function Zestaw({ projekt, analiza }: { projekt: Projekt; analiza: Analiza }) {
  const os = useOsX();
  const stan = useWidok((s) => s.stan);
  const wysokie = useWysokieOkno();
  const [tabela, ustawTabele] = useState(false);
  const zT = skrecanieWystepuje(analiza, stan);
  const dane = useMemo(
    () => (['M', 'V', ...(zT ? ['T'] : []), 'ugiecie'] as WielkoscWykresu[]).map((w) => daneWykresu(w, analiza, stan)),
    [analiza, stan, zT],
  );
  const miejsca = useMemo(() => miejscaCharakterystyczne(projekt, dane), [projekt, dane]);
  const podpory = useMemo(() => projekt.belka.podpory.map((p) => p.x), [projekt.belka.podpory]);
  const { [zT ? 'zT' : 'bezT']: wysokosci, os: wysOsi } = WYSOKOSCI[wysokie ? 'wysokie' : 'niskie'];

  const przelacznik = (
    <button type="button" className={css.przelacznik} aria-pressed={tabela} onClick={() => ustawTabele(!tabela)}>
      {tabela ? <ChartLine size={13} aria-hidden /> : <Table2 size={13} aria-hidden />}
      {tabela ? 'Wykresy' : 'Tabela'}
    </button>
  );
  if (tabela) {
    return (
      <div className={css.zestaw} data-wysokie={wysokie || undefined}>
        <header className={css.naglowek}><h3 className={css.tytulTabeli}>Wartości na długości belki</h3>{przelacznik}</header>
        <Tabela L={os.L} dane={dane} miejsca={miejsca} opisStanu={NAZWA_SKUTKU[stan]} />
      </div>
    );
  }
  return (
    <div className={css.zestaw} data-wysokie={wysokie || undefined}>
      <PoleKursora dane={dane} miejsca={miejsca.map((m) => m.x)} maksimum={() => najwiekszyBezwzglednie(dane[0]!)}>
        {dane.map((d, i) => (
          <Wykres
            key={d.wielkosc} dane={d} stan={stan} os={os} wysokosc={wysokosci[d.wielkosc]} podpory={podpory}
            dodatek={i === 0 ? przelacznik : null}
          />
        ))}
        {zT ? null : <p className={css.bezSkrecania}>Skręcanie nie występuje. Pojawi się, gdy siła działa poza osią belki albo dodasz moment skręcający.</p>}
        <Os os={os} wysokosc={wysOsi} />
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
export function PoleKursora({ dane, miejsca, maksimum, children }: PropsPola) {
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

export function BrakWynikow({ uwagi }: { uwagi: readonly Uwaga[] }) {
  return (
    <div className={css.brak} role="status">
      <h3>Tej belki nie da się policzyć</h3>
      {uwagi.map((u) => <p key={u.pole + u.tresc}>{u.tresc}</p>)}
    </div>
  );
}

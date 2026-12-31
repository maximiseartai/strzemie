import { Fragment } from 'react';
import { zestawienieZbiorcze } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { ODSTEP, WYS_WIERSZA, wnetrze, type Format } from '../prety/arkusz.ts';
import type { TrescKartki } from '../prety/OknoKartek.tsx';
import prety from '../prety/prety.module.css';
import { wysokoscUwag } from './arkusz.ts';
import { spisElementu, type ElementKompletu, type Komplet } from './komplet.ts';
import css from './rysunek.module.css';

export interface NaArkuszach {
  readonly element: ElementKompletu;
  readonly od: number;
  readonly ile: number;
}

const WIERSZE_POZA_ELEMENTAMI = 3;

const arkusze = ({ od, ile }: NaArkuszach): string => (ile > 1 ? `${od}–${od + ile - 1}` : String(od));

const kg = (v: number | null): string => (v === null ? '' : zapis(v, 1));

export function uwagiKompletu({ elementy, bezRysunku }: Komplet): string[] {
  return [...elementy.flatMap((e) => e.uwagi.map((u) => `${e.nazwa}: ${u}`)), ...bezRysunku.map(({ nazwa, powod }) => `${nazwa}, bez rysunku: ${powod}`)];
}

export const ileKartekZbiorczych = (ileElementow: number, uwagi: readonly string[], format: Format): number => czesciZestawienia(ileElementow, uwagi, format).length;

interface CzescZestawienia {
  readonly od: number;
  readonly do: number;
  readonly koniec: boolean;
}

function czesciZestawienia(ile: number, uwagi: readonly string[], format: Format): CzescZestawienia[] {
  const { szerokosc, wysokosc } = wnetrze(format);
  const naKartce = Math.max(1, Math.floor(wysokosc / WYS_WIERSZA) - WIERSZE_POZA_ELEMENTAMI);
  const naOstatniej = Math.max(1, Math.floor((wysokosc - wysokoscUwag(uwagi, szerokosc) - ODSTEP) / WYS_WIERSZA) - WIERSZE_POZA_ELEMENTAMI);
  const czesci: CzescZestawienia[] = [];
  let od = 0;

  while (ile - od > naOstatniej) {
    const dokad = Math.min(od + naKartce, ile - 1);
    czesci.push({ od, do: dokad, koniec: false });
    od = dokad;
  }

  return [...czesci, { od, do: ile, koniec: true }];
}

export function kartkiZbiorcze(komplet: Komplet, naArkuszach: readonly NaArkuszach[], format: Format): TrescKartki[] {
  const uwagi = uwagiKompletu(komplet);
  const { kolumny, wiersze, masa } = zestawienieZbiorcze(naArkuszach.map(({ element: e }) => ({ sztuk: e.sztuk, spis: spisElementu(e) })));

  const zMasa = naArkuszach.flatMap((q, i) => {
    const w = wiersze[i];

    return w ? [{ ...q, w }] : [];
  });

  const jednaStal = new Set(kolumny.map((k) => k.gatunek)).size === 1;

  return czesciZestawienia(naArkuszach.length, uwagi, format).map(({ od, do: dokad, koniec }) => ({
    obiekt: komplet.obiekt, bezDopisku: true, nazwa: 'Spis rysunków i wykaz stali', opis: 'Masa wszystkich sztuk razem', skale: 'bez skali',
    tresc: (
      <div>
        <table className={`${prety.wykazNaKartce} ${css.zbiorcze}`} aria-label="Zbiorczy wykaz stali">
          <thead>
            <tr style={{ height: WYS_WIERSZA }}><th rowSpan={2}>Poz.</th><th rowSpan={2}>Element</th><th rowSpan={2}>Kartki</th><th rowSpan={2}>Sztuk</th><th colSpan={kolumny.length} className={prety.nadSrednicami}>Masa, kg</th><th rowSpan={2}>Razem, kg</th></tr>
            <tr style={{ height: WYS_WIERSZA }}>{kolumny.map((k) => <th key={`${k.gatunek}/${k.srednica}`} className={prety.srednica}>⌀{k.srednica}{jednaStal ? '' : ` ${k.gatunek}`}</th>)}</tr>
          </thead>
          <tbody>
            {zMasa.slice(od, dokad).map(({ w, ...q }) => (
              <tr key={q.element.id} style={{ height: WYS_WIERSZA }}>
                <td>{q.element.nr}</td><td>{q.element.nazwa}</td><td>{arkusze(q)}</td><td>{q.element.sztuk}</td>
                {w.wKolumnach.map((v, k) => <Fragment key={k}><td>{kg(v)}</td></Fragment>)}<td>{kg(w.masa)}</td>
              </tr>
            ))}
            {koniec ? <tr className={prety.razem} style={{ height: WYS_WIERSZA }}><td /><td colSpan={3}>Masa stali{jednaStal && kolumny[0] ? ` ${kolumny[0].gatunek}` : ''}, kg</td>{kolumny.map((k) => <td key={`${k.gatunek}/${k.srednica}`}>{kg(k.masa)}</td>)}<td>{kg(masa)}</td></tr> : null}
          </tbody>
        </table>
        {koniec && uwagi.length > 0 ? <ul className={css.uwagi}>{uwagi.map((u) => <li key={u}>{u}</li>)}</ul> : null}
      </div>
    ),
  }));
}

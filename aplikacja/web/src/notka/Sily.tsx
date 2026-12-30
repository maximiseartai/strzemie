/** Wykresy M, V, T i ugięcia oraz reakcje. */
import type { Analiza, IdStanu, Projekt, Reakcja } from '@strzemie/silnik';
import { liczba, type Wielkosc } from '../format.ts';
import { utworzOsX } from '../os-x.ts';
import { daneWykresu, NAZWA_SKUTKU, skrecanieWystepuje } from '../wykresy/serie.ts';
import { Kawalki } from './Strony.tsx';
import { OsPozioma, Wykres } from './Wykres.tsx';
import css from './notka.module.css';

const WYSOKOSC = { M: 148, V: 116, T: 168, ugiecie: 96 };

/** Nośność porównujemy z obwiednią obliczeniową, a ugięcie z granicą przy obciążeniu quasi-stałym, bo tak każe 7.4.1(4). */
const STAN = { M: 'sgn', V: 'sgn', T: 'sgn', ugiecie: 'quasiStala' } as const;

export function Sily({ projekt, analiza, szerokosc }: { projekt: Projekt; analiza: Analiza; szerokosc: number }) {
  const os = utworzOsX(projekt.belka.dlugosc, szerokosc);
  const podpory = projekt.belka.podpory.map((p) => p.x).sort((a, b) => a - b);
  const zT = skrecanieWystepuje(analiza, 'sgn');
  return (
    <Kawalki>
      <div>
        {(['M', 'V', ...(zT ? ['T' as const] : []), 'ugiecie'] as const).map((w) => (
          <Wykres key={w} dane={daneWykresu(w, analiza, STAN[w])} stan={STAN[w]} os={os} wysokosc={WYSOKOSC[w]} podpory={podpory} />
        ))}
        <OsPozioma os={os} podpory={podpory} />
        {zT ? null : <p className={css.dopisek}>Skręcanie nie występuje.</p>}
      </div>
      <Reakcje projekt={projekt} reakcje={analiza.reakcje} />
    </Kawalki>
  );
}

const STANY: readonly IdStanu[] = ['charakterystyczna', 'quasiStala', 'sgn'];
const SKLADOWE: readonly { klucz: 'R' | 'M' | 'T'; nazwa: string; format: Wielkosc; jednostka: string }[] = [
  { klucz: 'R', nazwa: 'siła pionowa', format: 'sila', jednostka: 'kN' },
  { klucz: 'M', nazwa: 'moment utwierdzenia', format: 'moment', jednostka: 'kNm' },
  { klucz: 'T', nazwa: 'moment skręcający', format: 'moment', jednostka: 'kNm' },
];

function Reakcje({ projekt, reakcje }: { projekt: Projekt; reakcje: Record<IdStanu, Reakcja[]> }) {
  const podpory = [...projekt.belka.podpory].sort((a, b) => a.x - b.x);
  const wiersze = podpory.flatMap((p, i) => {
    const wStanach = STANY.map((s) => reakcje[s].find((r) => r.idPodpory === p.id));
    return SKLADOWE.filter(({ klucz }) => klucz === 'R' || wStanach.some((r) => r && Math.abs(r[klucz]) >= 0.05)).map((s) => ({
      ...s, id: p.id + s.klucz, litera: String.fromCharCode(65 + i), x: p.x, wartosci: wStanach.map((r) => r?.[s.klucz] ?? Number.NaN),
    }));
  });
  return (
    <div>
      <h3>Reakcje podpór</h3>
      <table className={css.tabela}>
        <thead>
          <tr><th scope="col">Podpora</th><th scope="col">x, m</th>{STANY.map((s) => <th key={s} scope="col">{NAZWA_SKUTKU[s]}</th>)}</tr>
        </thead>
        <tbody>
          {wiersze.map((w) => (
            <tr key={w.id}>
              <th scope="row">{w.litera}, {w.nazwa}, {w.jednostka}</th>
              <td>{liczba(w.x, 'polozenie')}</td>
              {w.wartosci.map((v, i) => <td key={STANY[i]}>{liczba(v, w.format)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={css.dopisek}>
        Reakcje dla kombinacji, która daje największy moment w belce.
        {podpory.length > 2 ? ' W belce ciągłej inne ułożenie obciążeń zmiennych może dać większą reakcję pojedynczej podpory.' : ''}
      </p>
    </div>
  );
}

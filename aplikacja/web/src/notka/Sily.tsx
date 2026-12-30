/** Wykresy M, V, T i ugięcia oraz reakcje. */
import type { Analiza, Projekt } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { utworzOsX } from '../os-x.ts';
import { reakcjePodpor, skladoweReakcji, skrajne, type StanReakcji } from '../wykresy/reakcje.ts';
import { daneNajwiekszegoUgiecia, daneWykresu, NAZWA_SKUTKU, skrecanieWystepuje } from '../wykresy/serie.ts';
import { Kawalki } from './Strony.tsx';
import { OsPozioma, Wykres } from './Wykres.tsx';
import css from './notka.module.css';

const WYSOKOSC = { M: 148, V: 116, T: 168, ugiecie: 96 };

/** Nośność porównujemy z obwiednią obliczeniową, a ugięcie z granicą przy obciążeniu quasi-stałym, bo tak każe 7.4.1(4). */
const STAN = { M: 'sgn', V: 'sgn', T: 'sgn', ugiecie: 'quasiStala' } as const;

export function Sily({ projekt, analiza, szerokosc }: { projekt: Projekt; analiza: Analiza; szerokosc: number }) {
  const os = utworzOsX(projekt.belka.dlugosc, szerokosc);
  const podpory = [...projekt.belka.podpory].sort((a, b) => a.x - b.x);
  const zT = skrecanieWystepuje(analiza, 'sgn');
  return (
    <Kawalki>
      <div>
        {(['M', 'V', ...(zT ? ['T' as const] : []), 'ugiecie'] as const).map((w) => (
          <Wykres key={w} dane={w === 'ugiecie' ? daneNajwiekszegoUgiecia(analiza) : daneWykresu(w, analiza, STAN[w])} stan={STAN[w]} os={os} wysokosc={WYSOKOSC[w]} podpory={podpory.map((p) => p.x)} />
        ))}
        <OsPozioma os={os} podpory={podpory} />
        <p className={css.dopisek}>
          Każde miejsce na wykresie ma własny, najgorszy dla siebie układ obciążeń.{zT ? '' : ' Skręcanie nie występuje.'}
        </p>
      </div>
      <Reakcje projekt={projekt} analiza={analiza} />
    </Kawalki>
  );
}

const STANY: readonly StanReakcji[] = ['charakterystyczna', 'quasiStala', 'sgn'];

function Reakcje({ projekt, analiza }: { projekt: Projekt; analiza: Analiza }) {
  const wStanach = STANY.map((s) => reakcjePodpor(projekt, analiza, s));
  const obliczeniowe = wStanach.at(-1)!;
  const wiersze = obliczeniowe.flatMap(({ podpora, zakres }, i) => skladoweReakcji(zakres).map((s) => ({
    s, podpora, zakresy: wStanach.map((r) => skrajne(r[i]!.zakres, s)),
  })));
  return (
    <div>
      <h3>Reakcje podpór</h3>
      <table className={css.tabela}>
        <thead>
          <tr><th scope="col">Podpora</th><th scope="col">x, m</th>{STANY.map((s) => <th key={s} scope="col">{NAZWA_SKUTKU[s]}</th>)}</tr>
        </thead>
        <tbody>
          {wiersze.map(({ s, podpora, zakresy }) => (
            <tr key={podpora.id + s.klucz}>
              <th scope="row">{podpora.id}, {s.nazwa}, {s.jednostka}</th>
              <td>{liczba(podpora.x, 'polozenie')}</td>
              {zakresy.map(([min, max], i) => <td key={STANY[i]}>{liczba(min, s.format)} do {liczba(max, s.format)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {obliczeniowe.filter((r) => r.przytrzymaj > 0).map((r) => (
        <p key={r.podpora.id} className={css.unoszenie} data-zle={r.odrywaSie || undefined}>
          Podpora {r.podpora.id}: belka chce się unieść i trzeba ją przytrzymać siłą obliczeniową {zJednostka(Math.ceil(r.przytrzymaj * 10 - 1e-9) / 10, 'sila')}, licząc także równowagę (EQU).
          {r.podpora.kotwa ? ` Kotwa ma ${zJednostka(r.podpora.kotwa, 'sila')}.` : ' Projekt nie podaje kotwy.'}
        </p>
      ))}
      <p className={css.dopisek}>Najmniejsza i największa ze wszystkich układów obciążeń. Każda liczba może pochodzić z innego układu.</p>
    </div>
  );
}

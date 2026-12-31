/** Wykresy M, V, T i ugięcia oraz reakcje. */
import type { Analiza, Projekt } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { utworzOsX } from '../os-x.ts';
import { maBok, NAZWA_RZUTU, type Rzut } from '@strzemie/edycja/kierunki';
import type { WielkoscWykresu } from '../stan/widok.ts';
import { reakcjePodpor, skladoweReakcji, skrajne, type StanReakcji } from '../wykresy/reakcje.ts';
import { daneNajwiekszegoUgiecia, daneWykresu, NAZWA_SKUTKU, skrecanieWystepuje, wielkosciWykresow } from '../wykresy/serie.ts';
import { Kawalki } from './Strony.tsx';
import { OsPozioma, Wykres } from './Wykres.tsx';
import css from './notka.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const WYSOKOSC = { M: 148, V: 116, N: 84, T: 168, ugiecie: 96 };

/** Nośność porównujemy z obwiednią obliczeniową, a ugięcie z granicą przy obciążeniu quasi-stałym, bo tak każe 7.4.1(4). */
const STAN = { M: 'sgn', V: 'sgn', N: 'sgn', T: 'sgn', ugiecie: 'quasiStala' } as const;

export function Sily({ projekt, analiza, szerokosc }: { projekt: Projekt; analiza: Analiza; szerokosc: number }) {
  const os = utworzOsX(projekt.belka.dlugosc, szerokosc);
  const podpory = [...projekt.belka.podpory].sort((a, b) => a.x - b.x);
  const zT = skrecanieWystepuje(analiza, 'sgn');
  const dwaKierunki = maBok(analiza);
  const dane = (w: WielkoscWykresu, rzut: Rzut) => (w === 'ugiecie' && !dwaKierunki ? daneNajwiekszegoUgiecia(analiza) : daneWykresu(w, analiza, STAN[w], rzut));
  const wykresy = (rzut: Rzut, wielkosci: readonly WielkoscWykresu[]) => (
    <div key={rzut}>
      {dwaKierunki ? <h3>{NAZWA_RZUTU[rzut]}</h3> : null}
      {wielkosci.map((w) => <Wykres key={w} dane={dane(w, rzut)} stan={STAN[w]} os={os} wysokosc={WYSOKOSC[w]} podpory={podpory.map((p) => p.x)} />)}
      <OsPozioma os={os} podpory={podpory} />
      {rzut === 'boku' ? (
        <p className={css.dopisek}>
          Każde miejsce na wykresie ma własny, najgorszy dla siebie układ obciążeń.{zT ? '' : ' Skręcanie nie występuje.'}
        </p>
      ) : (
        <p className={css.dopisek}>W programach Robot i RFEM moment w bok M<sub>z</sub> ma przeciwny znak.</p>
      )}
    </div>
  );
  return (
    <Kawalki>
      {wykresy('boku', wielkosciWykresow(analiza, 'sgn', 'boku'))}
      {/* Siła podłużna i skręcanie są z obu stron takie same, więc stoją raz. */}
      {dwaKierunki ? wykresy('gory', wielkosciWykresow(analiza, 'sgn', 'gory').filter((w) => w !== 'N' && w !== 'T')) : null}
      <Reakcje projekt={projekt} analiza={analiza} />
    </Kawalki>
  );
}

const STANY: readonly StanReakcji[] = ['charakterystyczna', 'quasiStala', 'sgn'];

function Reakcje({ projekt, analiza }: { projekt: Projekt; analiza: Analiza }) {
  const wStanach = STANY.map((s) => reakcjePodpor(projekt, analiza, s));
  const obliczeniowe = wymagane(wStanach.at(-1), 'wartość w stanie');
  const wiersze = obliczeniowe.flatMap(({ podpora, zakres }, i) => skladoweReakcji({ podpora, zakres }).map((s) => ({
    s, podpora, zakresy: wStanach.map((r) => skrajne(wymagane(r[i], 'wartość').zakres, s)),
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

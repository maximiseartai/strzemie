import { useMemo, useState } from 'react';
import { reakcjePodpor, rownaniaReakcji, sprawdzenieReakcji, tex4, type Reakcja, type RownanieRownowagi } from '@strzemie/metody';
import type { Rachunek } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import css from './przemieszczenia.module.css';

export interface StanDoReakcji {
  klucz: string;
  nazwa: string;
  slownie: string;
  rachunek: Rachunek;
  odJedynki: boolean;
}

const wynikReakcji = (q: Reakcja, odJedynki: boolean): string => `${q.symbol} = ${tex4(q.wartosc)}${odJedynki ? '' : `\\;\\text{${q.jednostka}}`}`;

function zdanieBezRownan(stopien: number, odJedynki: boolean): string {
  if (stopien === 0) return 'Reakcje z równowagi wszystkich części układu.';

  return odJedynki
    ? 'Układ jest niewyznaczalny, więc te reakcje wychodzą z metody sił, a równowaga je sprawdza.'
    : 'Sama równowaga nie wystarcza. Te reakcje wychodzą z metody sił albo przemieszczeń, a równowaga je sprawdza.';
}

function Rownania({ rownania, odJedynki }: { rownania: readonly RownanieRownowagi[]; odJedynki: boolean }) {
  return (
    <ol className={css.rownaniaReakcji}>
      {rownania.map((q) => (
        <li key={`${q.suma}-${q.czesc?.join() ?? ''}`}>
          <Wzor tex={`${q.suma} = 0`} />
          <div>
            {q.czesc ? <p>Tylko część z podporą {q.czesc.join(' i ')}. W przegubie moment jest zerem.</p> : null}
            <Wzor tex={`${q.rozpisane} = 0`} />
          </div>
          <div>{q.daje.map((d) => <Wzor key={d.symbol} tex={wynikReakcji(d, odJedynki)} />)}</div>
        </li>
      ))}
    </ol>
  );
}

export function Reakcje({ rachunek, odJedynki = false }: { rachunek: Rachunek; odJedynki?: boolean }) {
  const { reakcje, rownania, sprawdzenie } = useMemo(
    () => ({ reakcje: reakcjePodpor(rachunek), rownania: rownaniaReakcji(rachunek), sprawdzenie: sprawdzenieReakcji(rachunek) }),
    [rachunek],
  );

  return (
    <>
      {rownania ? <Rownania rownania={rownania} odJedynki={odJedynki} /> : (
        <>
          <p>{zdanieBezRownan(rachunek.wynik.wyznaczalnosc.stopien, odJedynki)}</p>
          <div className={css.wynikiReakcji}>{reakcje.map((q) => <Wzor key={q.symbol} tex={wynikReakcji(q, odJedynki)} />)}</div>
        </>
      )}
      {sprawdzenie.length > 0 ? (
        <div className={css.spr} role="group" aria-label="Sprawdzenie reakcji">
          <b>SPR.</b>
          <div>{sprawdzenie.map((q) => <Wzor key={q.suma} tex={`${q.suma} = ${q.rozpisane} = ${tex4(q.wynik)}`} />)}</div>
        </div>
      ) : null}
      {reakcje.some((q) => q.wartosc < 0) ? <p>H dodatnia działa w prawo, V w górę, a moment zgodnie z zegarem. Minus znaczy, że jest odwrotnie.</p> : null}
    </>
  );
}

export function ReakcjeStanow({ stany }: { stany: readonly StanDoReakcji[] }) {
  const [klucz, wybierz] = useState(stany[0]?.klucz);
  const wybrany = stany.find((s) => s.klucz === klucz) ?? stany[0];

  if (!wybrany) return null;

  return (
    <section className={css.reakcjeStanow} aria-label="Reakcje w stanach">
      <h4>Reakcje</h4>
      {stany.length > 1 ? (
        <div className={css.pary} role="group" aria-label="Stan, którego reakcje widać">
          {stany.map((s) => (
            <button key={s.klucz} type="button" aria-pressed={s === wybrany} onClick={() => wybierz(s.klucz)}>
              <span className="tylko-czytnik">{s.slownie}</span>
              <span aria-hidden><Wzor tex={s.nazwa} /></span>
            </button>
          ))}
        </div>
      ) : null}
      <Reakcje rachunek={wybrany.rachunek} odJedynki={wybrany.odJedynki} />
    </section>
  );
}

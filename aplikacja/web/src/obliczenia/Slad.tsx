/** Ślad jednego sprawdzenia: krok po kroku od danych do wykorzystania. */
import { useState, type KeyboardEvent } from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import type { Krok } from '@strzemie/silnik';
import { Przycisk } from '../ui/index.tsx';
import { useKroki } from './kroki.ts';
import { Pojecie } from './Pojecie.tsx';
import { Tekst } from './Tekst.tsx';
import { Wzor } from './Wzor.tsx';
import { zapiszWynik } from './zapis.ts';
import css from './obliczenia.module.css';

export function Slad({ id, nauka }: { id: string; nauka: boolean }) {
  const kroki = useKroki(id);
  if (kroki.length === 0) return <p className={css.pusto}>Ten warunek nie ma osobnych obliczeń.</p>;
  return <Tok kroki={kroki} nauka={nauka} />;
}

/** Wszystkie kroki naraz albo po jednym, z wynikiem do odgadnięcia. */
export const Tok = ({ kroki, nauka }: { kroki: readonly Krok[]; nauka: boolean }) =>
  (nauka ? <SladDoNauki kroki={kroki} /> : <Kroki kroki={kroki} odsloniete={kroki.length} />);

export function Kroki({ kroki, odsloniete }: { kroki: readonly Krok[]; odsloniete: number }) {
  return (
    <ol className={css.kroki}>
      {/* Kolejność kroków jest stała, a symbole mogą się powtarzać, więc kluczem jest miejsce. */}
      {kroki.slice(0, odsloniete + 1).map((k, i) => {
        const zakryty = i >= odsloniete;
        return (
          <li key={i} className={css.krok} data-zakryty={zakryty || undefined}>
            <div className={css.objasnienie}>
              {k.nazwa ? <Pojecie tytul={k.nazwa} tresc={<Tekst>{k.opis}</Tekst>}>{k.nazwa}</Pojecie> : <Tekst>{k.opis}</Tekst>}
              <span className={css.punkt}>{k.punkt}</span>
            </div>
            <div className={css.rachunek}>
              <Wzor tex={k.wzor} className={css.wzor} />
              <Wzor tex={k.podstawienie} className={css.podstawienie} />
              <div className={css.wynik}>
                <Wzor tex={`${k.symbol} =`} />
                <strong data-zakryty={zakryty || undefined}><span>{zapiszWynik(k.wynik, k.jednostka)}</span></strong>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function SladDoNauki({ kroki }: { kroki: readonly Krok[] }) {
  const [odsloniete, ustaw] = useState(0);
  const nastepny = kroki[odsloniete];
  const klawisz = (e: KeyboardEvent) => {
    const krok = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (krok === 0) return;
    e.preventDefault();
    ustaw((n) => Math.min(Math.max(n + krok, 0), kroki.length));
  };
  return (
    <div onKeyDown={klawisz}>
      <div className={css.nauka}>
        <p aria-live="polite">
          {nastepny ? `Krok ${odsloniete + 1} z ${kroki.length}` : 'Koniec'}
        </p>
        <Przycisk znak={nastepny ? Eye : RotateCcw} wariant={nastepny ? 'glowny' : 'zwykly'} onClick={() => ustaw(nastepny ? odsloniete + 1 : 0)}>
          {nastepny ? 'Odsłoń wynik' : 'Od początku'}
        </Przycisk>
      </div>
      <Kroki kroki={kroki} odsloniete={odsloniete} />
    </div>
  );
}

/** Ślad jednego sprawdzenia: krok po kroku od danych do wykorzystania. */
import { useState, type KeyboardEvent } from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import { zrodlaKroku, type Krok } from '@strzemie/silnik';
import { useNaDrodze } from '../droga/czytaj.ts';
import { otworzDroge, useDroga, zamknijDroge } from '../droga/stan.ts';
import { Przycisk } from '../ui/index.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { useKroki } from './kroki.ts';
import { Pojecie } from './Pojecie.tsx';
import { Tekst } from './Tekst.tsx';
import { Wzor } from './Wzor.tsx';
import { zapiszWynik } from './zapis.ts';
import css from './obliczenia.module.css';

export function Slad({ id, nauka }: { id: string; nauka: boolean }) {
  const kroki = useKroki(id);

  return kroki.length === 0 ? <p className={css.pusto}>Ten warunek nie ma osobnych obliczeń.</p> : <TokZDroga id={id} kroki={kroki} nauka={nauka} />;
}

export function TokZDroga({ id, kroki, nauka }: { id: string; kroki: readonly Krok[]; nauka: boolean }) {
  const wybrany = useDroga((s) => (s.otwarta?.sprawdzenie === id ? s.otwarta.krok : null));
  const naDrodze = useNaDrodze(id, kroki);

  if (nauka) return <SladDoNauki kroki={kroki} />;

  return <Kroki kroki={kroki} odsloniete={kroki.length} droga={{ wybrany, naDrodze, pokaz: (nr) => (nr === wybrany ? zamknijDroge() : otworzDroge(id, nr)) }} />;
}

export interface DrogaKrokow {
  readonly wybrany: number | null;
  readonly naDrodze: ReadonlySet<number> | null;
  readonly pokaz: (nr: number) => void;
}

function gdzieNaDrodze(droga: DrogaKrokow | undefined, nr: number): 'wybrany' | 'na' | 'poza' | undefined {
  if (!droga?.naDrodze) return undefined;

  return droga.wybrany === nr ? 'wybrany' : droga.naDrodze.has(nr) ? 'na' : 'poza';
}

/** Wszystkie kroki naraz albo po jednym, z wynikiem do odgadnięcia. */
export const Tok = ({ kroki, nauka }: { kroki: readonly Krok[]; nauka: boolean }) =>
  (nauka ? <SladDoNauki kroki={kroki} /> : <Kroki kroki={kroki} odsloniete={kroki.length} />);

export function Kroki({ kroki, odsloniete, droga }: { kroki: readonly Krok[]; odsloniete: number; droga?: DrogaKrokow }) {
  return (
    <ol className={css.kroki}>
      {/* Kolejność kroków jest stała, a symbole mogą się powtarzać, więc kluczem jest miejsce. */}
      {kroki.slice(0, odsloniete + 1).map((k, i) => {
        const zakryty = i >= odsloniete;
        return (
          <li key={i} className={css.krok} data-zakryty={zakryty || undefined} data-droga={gdzieNaDrodze(droga, i)}>
            <div className={css.objasnienie}>
              {k.nazwa ? <Pojecie tytul={k.nazwa} tresc={<Tekst>{k.opis}</Tekst>}>{k.nazwa}</Pojecie> : <Tekst>{k.opis}</Tekst>}
              <span className={css.punkt}>{k.punkt}</span>
            </div>
            <div className={css.rachunek}>
              <Wzor tex={k.wzor} className={css.wzor} />
              <Wzor tex={k.podstawienie} className={css.podstawienie} />
              <div className={css.wynik}>
                <Wzor tex={`${k.symbol} =`} />
                <WynikKroku k={k} nr={i} zakryty={zakryty} droga={droga} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

interface PropsWyniku {
  readonly k: Krok;
  readonly nr: number;
  readonly zakryty: boolean;
  readonly droga: DrogaKrokow | undefined;
}

function WynikKroku({ k, nr, zakryty, droga }: PropsWyniku) {
  const zapisany = zapiszWynik(k.wynik, k.jednostka);
  const wynik = <strong data-zakryty={zakryty || undefined}><span>{zapisany}</span></strong>;

  if (!droga || !zrodlaKroku(k)) return wynik;

  return <Odnosnik aria-label={`${zapisany}, skąd ta liczba`} aria-pressed={droga.wybrany === nr} onClick={() => droga.pokaz(nr)}>{wynik}</Odnosnik>;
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

import { useMemo, useRef } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import type { Uklad } from '@strzemie/uklady';
import { liczba } from '../format.ts';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { useWidok } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { Kopiuj } from '../wykresy/Kopiuj.tsx';
import { PasekWykresow } from './PasekWykresow.tsx';
import { rysowanie, ustaw } from './stan.ts';
import { useCzekaNaPoprawki } from './poprawki.ts';
import { tabeleDoSchowka, tabeleKonstrukcji, type KolumnaTabeli, type TabelaKonstrukcji, type WierszTabeli } from './tabele.ts';
import type { Obliczona } from './wynik.ts';
import css from './tabele.module.css';
import cssWykresow from '../wykresy/wykresy.module.css';

function pokazNaRysunku({ co, id }: WierszTabeli['rzecz']): void {
  ustaw({ narzedzie: null, od: null, zaznaczone: { co, ids: [id] } });
  useWidok.setState({ widok: '3d' });
}

const ZNAKI = new Map([
  ['N', { tytul: 'Siła podłużna', tresc: 'Dodatnia rozciąga pręt, ujemna go ściska.' }],
  ['V', { tytul: 'Siła poprzeczna', tresc: 'Dodatnia obraca wycięty kawałek pręta zgodnie z zegarem.' }],
  ['M', { tytul: 'Moment zginający', tresc: 'Dodatni rozciąga spód pręta, a w słupie jego prawą stronę.' }],
]);

function Naglowek({ k: { naglowek } }: { k: KolumnaTabeli }) {
  const znak = ZNAKI.get(naglowek);

  return znak ? <Pojecie {...znak}>{naglowek}</Pojecie> : naglowek;
}

function Tabela({ t: { nazwa, skad, pierwsza, druga, kolumny, wiersze } }: { t: TabelaKonstrukcji }) {
  return (
    <table>
      <caption>{nazwa}{skad ? `, ${skad}` : ''}</caption>
      <thead>
        <tr>
          <th scope="col">{pierwsza}</th>
          {druga ? <th scope="col" className={css.miejsce}>{druga}</th> : null}
          {kolumny.map((k) => <th key={k.naglowek} scope="col"><Naglowek k={k} /> <span>{k.jednostka}</span></th>)}
        </tr>
      </thead>
      <tbody>
        {wiersze.map((w, i) => (
          <tr key={w.klucz} data-zaznaczony={rysowanie().zaznaczone?.ids.some((id) => id === w.rzecz.id) || undefined} onClick={() => pokazNaRysunku(w.rzecz)}>
            <th scope="row">{wiersze[i - 1]?.nazwa === w.nazwa ? <span className="tylko-czytnik">{w.nazwa}</span> : <Odnosnik>{w.nazwa}</Odnosnik>}</th>
            {druga ? <td className={css.miejsce}>{w.miejsce}</td> : null}
            {w.wartosci.map((v, j) => <td key={kolumny[j]!.naglowek}>{liczba(v, kolumny[j]!.format)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function TabeleKonstrukcji({ u, w }: { u: Uklad; w: Obliczona }) {
  const czeka = useCzekaNaPoprawki(u);
  const tabele = useMemo(() => tabeleKonstrukcji(u, w, !czeka), [u, w, czeka]);
  const ramka = useRef<HTMLDivElement>(null);

  return (
    <div className={`${cssWykresow.tabela} ${css.tabele}`}>
      <PasekWykresow teraz="tabela">
        <Kopiuj tabela={ramka} tekst={() => tabeleDoSchowka(tabele)} />
        <Przycisk znak={FileSpreadsheet} onClick={() => void import('../wymiana/zapis.ts').then((m) => m.pobierzXlsx(tabele, u.nazwa))}>Do Excela</Przycisk>
      </PasekWykresow>
      <div ref={ramka} className={`${cssWykresow.przewijana} ${css.przewijane}`} tabIndex={0} role="region" aria-label="Tabele wyników">
        {tabele.map((t) => <Tabela key={t.nazwa} t={t} />)}
        {czeka ? <p role="status">Liczą się ugięcia przęseł.</p> : null}
      </div>
    </div>
  );
}

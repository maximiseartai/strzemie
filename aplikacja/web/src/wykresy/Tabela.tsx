import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { liczba } from '../format.ts';
import { przypnijX, wskazX } from '../stan/widok.ts';
import type { Miejsce } from './miejsca.ts';
import type { DaneWykresu } from './serie.ts';
import { kolumnyTabeli, tekstDoSchowka, wierszeTabeli } from './wiersze.ts';
import css from './wykresy.module.css';

/** `powrot` to przełącznik, który zamienia tabelę z powrotem na wykresy. */
export function Tabela({ L, dane, miejsca, powrot }: { L: number; dane: readonly DaneWykresu[]; miejsca: readonly Miejsce[]; powrot: ReactNode }) {
  const kolumny = useMemo(() => kolumnyTabeli(dane), [dane]);
  const wiersze = useMemo(() => wierszeTabeli(L, miejsca, kolumny, dane[0]!.x), [L, miejsca, kolumny, dane]);
  const tabela = useRef<HTMLTableElement>(null);
  const [stan, ustawStan] = useState<'gotowe' | 'skopiowane' | 'zaznaczone'>('gotowe');

  const kopiuj = async () => {
    try {
      await navigator.clipboard.writeText(tekstDoSchowka(kolumny, wiersze));
      ustawStan('skopiowane');
    } catch {
      // Schowek działa tylko na bezpiecznym adresie. Bez niego zostaje zaznaczenie do skopiowania klawiszem.
      window.getSelection()?.selectAllChildren(tabela.current!);
      ustawStan('zaznaczone');
    }
    setTimeout(() => ustawStan('gotowe'), 2500);
  };

  return (
    <div className={css.tabela}>
      <header className={css.nadTabela}>
        <button type="button" className={css.przelacznik} onClick={() => void kopiuj()}>
          {stan === 'skopiowane' ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
          <span aria-live="polite">{stan === 'gotowe' ? 'Kopiuj' : stan === 'skopiowane' ? 'Skopiowano' : 'Zaznaczono, skopiuj'}</span>
        </button>
        {powrot}
      </header>
      <div className={css.przewijana}>
        <table ref={tabela}>
          <thead>
            <tr>
              <th scope="col">x <span>m</span></th>
              <th scope="col">miejsce</th>
              {kolumny.map((k) => <th key={k.klucz} scope="col">{k.naglowek} <span>{k.jednostka}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {wiersze.map((w) => (
              <tr key={w.klucz} onPointerEnter={() => wskazX(w.x)} onPointerLeave={() => wskazX(null)} onClick={() => przypnijX(w.x)}>
                <th scope="row">{liczba(w.x, 'polozenie')}</th>
                <td>{w.opis}</td>
                {w.wartosci.map((v, i) => <td key={kolumny[i]!.klucz}>{liczba(v, kolumny[i]!.format)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

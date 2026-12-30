import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Copy } from 'lucide-react';
import { liczba } from '../format.ts';
import { Symbol } from '../obliczenia/Tekst.tsx';
import { przypnijX, wskazX } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import type { Miejsce } from './miejsca.ts';
import { skladoweReakcji, skrajne, type ReakcjaPodpory } from './reakcje.ts';
import type { DaneWykresu } from './serie.ts';
import { kolumnyTabeli, reakcjeDoSchowka, tekstDoSchowka, wierszeTabeli } from './wiersze.ts';
import css from './wykresy.module.css';

interface Props {
  L: number;
  dane: readonly DaneWykresu[];
  miejsca: readonly Miejsce[];
  reakcje: readonly ReakcjaPodpory[];
  /** Nazwa obciążeń, od których są reakcje, na przykład „obliczeniowe”. */
  odCzego: string;
  /** Przełącznik, który zamienia tabelę z powrotem na wykresy. */
  powrot: ReactNode;
}

export function Tabela({ L, dane, miejsca, reakcje, odCzego, powrot }: Props) {
  const kolumny = useMemo(() => kolumnyTabeli(dane), [dane]);
  const wiersze = useMemo(() => wierszeTabeli(L, miejsca, kolumny, dane[0]!.x), [L, miejsca, kolumny, dane]);
  const tabela = useRef<HTMLDivElement>(null);
  const [stan, ustawStan] = useState<'gotowe' | 'skopiowane' | 'zaznaczone'>('gotowe');

  const kopiuj = async () => {
    try {
      await navigator.clipboard.writeText(`${tekstDoSchowka(kolumny, wiersze)}\n\n${reakcjeDoSchowka(reakcje, odCzego)}`);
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
        <Przycisk znak={Copy} onClick={() => void kopiuj()}>
          <span aria-live="polite">{stan === 'gotowe' ? 'Kopiuj' : stan === 'skopiowane' ? 'Skopiowano' : 'Zaznaczono, skopiuj'}</span>
        </Przycisk>
        {powrot}
      </header>
      <div ref={tabela} className={css.przewijana} tabIndex={0} role="region" aria-label="Siły i reakcje">
        <table>
          <thead>
            <tr>
              <th scope="col">x <span>m</span></th>
              <th scope="col">miejsce</th>
              {kolumny.map((k) => <th key={k.klucz} scope="col"><Symbol>{k.naglowek}</Symbol> <span>{k.jednostka}</span></th>)}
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
        <table>
          <caption>Reakcje podpór, {odCzego}</caption>
          <thead>
            <tr><th scope="col">x <span>m</span></th><th scope="col">podpora</th><th scope="col">najmniejsza</th><th scope="col">największa</th></tr>
          </thead>
          <tbody>
            {reakcje.flatMap(({ podpora, zakres }) => skladoweReakcji({ podpora, zakres }).map((s) => (
              <tr key={podpora.id + s.klucz}>
                <th scope="row">{liczba(podpora.x, 'polozenie')}</th>
                <td>{podpora.id}, {s.nazwa}, {s.jednostka}</td>
                {skrajne(zakres, s).map((v, i) => <td key={i}>{liczba(v, s.format)}</td>)}
              </tr>
            )))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

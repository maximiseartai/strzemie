/** Wybór po rysunku: znak z wykładów, a obok niego cała nazwa. Najczęstsze widać od razu, reszta czeka pod przyciskiem. */
import { useState, type ReactNode } from 'react';
import { Ellipsis } from 'lucide-react';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Przycisk } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import css from './podpora.module.css';

export interface OpcjaZRysunkiem<T extends string> {
  wartosc: T;
  nazwa: string;
  /** Druga nazwa z wykładów. */
  inaczej?: string | undefined;
  rysunek: ReactNode;
}

interface Props<T extends string> {
  nazwa: string;
  /** null = zestaw, którego nie ma na liście. */
  wartosc: T | null;
  opcje: readonly OpcjaZRysunkiem<T>[];
  /** Ile pierwszych opcji widać od razu. */
  odRazu: number;
  /** Przycisk, który odsłania resztę. */
  reszta?: string;
  znakReszty?: Znak;
  onZmiana: (v: T) => void;
}

export function WyborZRysunku<T extends string>({ nazwa, wartosc, opcje, odRazu, reszta, znakReszty = Ellipsis, onZmiana }: Props<T>) {
  const [wszystkie, ustaw] = useState(false);
  // Wybrana zostaje na widoku także wtedy, gdy należy do rzadszych.
  const widoczne = wszystkie ? opcje : opcje.filter((o, i) => i < odRazu || o.wartosc === wartosc);
  return (
    <>
      <ToggleGroup
        aria-label={nazwa} orientation="vertical" className={css.wybor} value={wartosc === null ? [] : [wartosc]}
        onValueChange={([nowa]) => { if (nowa) onZmiana(nowa as T); }}
      >
        {widoczne.map((o) => (
          <Toggle key={o.wartosc} value={o.wartosc} className={css.opcja}>
            {o.rysunek}
            <span>{o.nazwa}{o.inaczej ? <span className={css.inaczej}>, {o.inaczej}</span> : null}</span>
          </Toggle>
        ))}
      </ToggleGroup>
      {opcje.length > odRazu ? <Przycisk znak={znakReszty} rozwija aria-expanded={wszystkie} onClick={() => ustaw(!wszystkie)}>{reszta}</Przycisk> : null}
    </>
  );
}

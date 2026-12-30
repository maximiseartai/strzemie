/** Małe części wspólne dla układania i rozwiązywania: pole na liczbę, której może jeszcze nie być, i podpis na rysunku. */
import { useState, type KeyboardEvent } from 'react';
import { NumberField } from '@base-ui/react/number-field';
import type { Pole } from '@strzemie/zadania';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { POLE } from '../ui/index.tsx';
import { wartoscPola } from './opis.ts';
import css from './zadania.module.css';
import rysunek from './rysunek.module.css';
import { zaznaczPoKliku } from '../ui/zaznacz.ts';

interface PropsLiczby {
  nazwa: string;
  jednostka?: string;
  wartosc: number | null;
  /** Dopiero po zatwierdzeniu: Enterem albo wyjściem z pola. */
  onZmiana: (v: number | null) => void;
  calkowita?: boolean;
  min?: number;
  max?: number;
  opisujeJe?: string;
}

/** Enter zatwierdza i przechodzi do następnego pola w tej samej grupie. */
function nastepne(e: KeyboardEvent<HTMLInputElement>): void {
  if (e.key !== 'Enter') return;
  const pola = [...e.currentTarget.closest('[data-pola]')?.querySelectorAll<HTMLInputElement>('input[inputmode]') ?? []];
  const dalsze = pola[pola.indexOf(e.currentTarget) + 1];
  if (dalsze) dalsze.focus();
  else e.currentTarget.blur();
}

export function PustaLiczba({ nazwa, jednostka, wartosc, onZmiana, calkowita = false, opisujeJe, ...zakres }: PropsLiczby) {
  // Wpisywana liczba żyje w polu, dopóki ktoś jej nie zatwierdzi. Inaczej odświeżenie ekranu w trakcie pisania by ją skasowało.
  const [robocza, ustawRobocza] = useState(wartosc);
  const [ostatnia, zapamietaj] = useState(wartosc);
  if (wartosc !== ostatnia) {
    zapamietaj(wartosc);
    ustawRobocza(wartosc);
  }
  return (
    <NumberField.Root
      className={css.liczba} value={robocza} onValueChange={(v) => ustawRobocza(v)} onValueCommitted={(v) => onZmiana(v)} locale="pl-PL" step={calkowita ? 1 : 'any'} {...zakres}
      format={{ maximumFractionDigits: calkowita ? 0 : 6, useGrouping: false }}
    >
      <NumberField.Group className={POLE.ramka}>
        <NumberField.Input className={POLE.wejscie} aria-label={jednostka ? `${nazwa}, ${jednostka}` : nazwa} aria-describedby={opisujeJe} onKeyDown={nastepne} {...zaznaczPoKliku} />
        {jednostka ? <span className={POLE.jednostka} aria-hidden>{jednostka}</span> : null}
      </NumberField.Group>
    </NumberField.Root>
  );
}

/** Podpis z samą liczbą, na rysunku bez przycisków. `symbol` zastępuje nazwę obciążenia tam, gdzie liczba się zmienia. */
export const Podpis = ({ pole, nazwa, symbol }: { pole: Pole | null; nazwa: string; symbol: string | undefined }) => (
  <span className={rysunek.podpis}>
    {symbol ? <span>{`${symbol} = `}</span> : nazwa ? <span className={rysunek.nazwa}>{nazwa}</span> : null}
    {pole ? symbol ? <b>{wartoscPola(pole)}</b> : <span>{wartoscPola(pole)}</span> : null}
  </span>
);

export const szerokoscNapisu = (pole: Pole | null, nazwa: string, symbol: string | undefined): number =>
  szerokoscTekstu([symbol ? `${symbol} =` : nazwa, pole ? wartoscPola(pole) : ''].filter(Boolean).join(' '), PISMO) * (symbol ? 1.05 : 1) + 12;

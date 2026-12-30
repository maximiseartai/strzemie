/** Ile razy większe niż naprawdę są przemieszczenia na rysunku. Bez tej liczby ktoś mógłby wziąć rysunek za prawdę. */
import { Minus, Plus } from 'lucide-react';
import { Przycisk } from '../ui/index.tsx';
import { dana } from './liczby.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

const [NAJMNIEJ, NAJWIECEJ] = [1 / 8, 8];

export function Powiekszenie({ razy }: { razy: number }) {
  const mnoznik = usePrzemieszczenia((s) => s.powiekszenie);
  const zmien = (k: number) => ustaw({ powiekszenie: Math.min(Math.max(mnoznik * k, NAJMNIEJ), NAJWIECEJ) });
  return (
    <div className={css.powiekszenie} role="group" aria-label="Powiększenie przemieszczeń">
      <Przycisk znak={Minus} ikona="Mniejsze przemieszczenia na rysunku" disabled={mnoznik <= NAJMNIEJ} onClick={() => zmien(1 / 2)} />
      <span>{dana(razy)} razy większe</span>
      <Przycisk znak={Plus} ikona="Większe przemieszczenia na rysunku" disabled={mnoznik >= NAJWIECEJ} onClick={() => zmien(2)} />
    </div>
  );
}

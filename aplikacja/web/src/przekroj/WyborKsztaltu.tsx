/** Siedem kształtów do wyboru. Rysunek mówi wszystko, nazwa pozwala o nim rozmawiać. */
import type { ReactNode } from 'react';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { geometriaPrzekroju, KSZTALTY, PRZEKROJE_DOMYSLNE, type IdKsztaltu } from '@strzemie/silnik';
import { NAZWA_KSZTALTU } from './ksztalt.ts';
import { obrysWSkali, utworzRzut } from './uklad.ts';
import css from './wymiary.module.css';

const IKONA = { szer: 44, wys: 32 } as const;

const OBRYS = Object.fromEntries(KSZTALTY.map((id) => {
  const g = geometriaPrzekroju(PRZEKROJE_DOMYSLNE[id]);
  const { od, do: dokad } = g.szerokoscCalkowita;
  const skala = Math.min((IKONA.szer - 2) / (dokad - od), (IKONA.wys - 2) / g.h);
  return [id, obrysWSkali(g, utworzRzut(skala, IKONA.szer / 2 + ((od + dokad) / 2) * skala, IKONA.wys - 1))];
})) as Record<IdKsztaltu, string>;

/** Pod małym rysunkiem mieści się jedno słowo. */
const PODPIS: Record<IdKsztaltu, string> = { ...NAZWA_KSZTALTU, teowyOdwrocony: 'Odwrócony' };

export default function WyborKsztaltu({ wartosc, onZmiana, bez, children }: {
  wartosc: IdKsztaltu | null; onZmiana: (id: IdKsztaltu) => void;
  /** Kształt, którego nie ma sensu wybierać, bo jest już po drugiej stronie porównania. */
  bez?: IdKsztaltu;
  /** Ósme miejsce w siatce. */
  children?: ReactNode;
}) {
  return (
    <ToggleGroup
      aria-label="Kształt przekroju" className={css.wybor} value={wartosc === null ? [] : [wartosc]}
      onValueChange={([nowy]) => { if (nowy) onZmiana(nowy as IdKsztaltu); }}
    >
      {KSZTALTY.filter((id) => id !== bez).map((id) => (
        <Toggle key={id} value={id} className={css.ksztalt} aria-label={NAZWA_KSZTALTU[id]}>
          <svg width={IKONA.szer} height={IKONA.wys} aria-hidden><path d={OBRYS[id]} /></svg>
          <span>{PODPIS[id]}</span>
        </Toggle>
      ))}
      {children}
    </ToggleGroup>
  );
}

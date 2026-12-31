/** Siedem kształtów do wyboru. Rysunek mówi wszystko, nazwa pozwala o nim rozmawiać. */
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { geometriaPrzekroju, KSZTALTY, PRZEKROJE_DOMYSLNE, type IdKsztaltu } from '@strzemie/silnik';
import { Dymek } from '../ui/index.tsx';
import { ZnakKlockow } from '../ui/znaki.tsx';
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

/** Wartość kafelka, który nie jest kształtem belki, tylko wyjściem do przekroju z klocków. */
const DOWOLNY = 'dowolny';

export default function WyborKsztaltu({ wartosc, onZmiana, bez, onDowolny }: {
  wartosc: IdKsztaltu | null; onZmiana: (id: IdKsztaltu) => void;
  /** Kształt, którego nie ma sensu wybierać, bo jest już po drugiej stronie porównania. */
  bez?: IdKsztaltu;
  /** Ósmy kafelek: przekrój z klocków, bez belki. */
  onDowolny?: () => void;
}) {
  const zaznaczone: string[] = wartosc === null ? [] : [wartosc];

  return (
    <ToggleGroup
      aria-label="Kształt przekroju" className={css.wybor} value={zaznaczone}
      onValueChange={(wybrane) => {
        const ksztalt = KSZTALTY.find((id) => id === wybrane[0]);

        if (wybrane.includes(DOWOLNY)) onDowolny?.();
        else if (ksztalt) onZmiana(ksztalt);
      }}
    >
      {KSZTALTY.filter((id) => id !== bez).map((id) => (
        <Toggle key={id} value={id} className={css.ksztalt} aria-label={NAZWA_KSZTALTU[id]}>
          <svg width={IKONA.szer} height={IKONA.wys} aria-hidden><path d={OBRYS[id]} /></svg>
          <span>{PODPIS[id]}</span>
        </Toggle>
      ))}
      {onDowolny ? (
        <Dymek tresc="Z klocków i profili, bez belki. Belka żelbetowa ma siedem kształtów, bo tylko w nich program wie, co przenosi ścinanie i gdzie idą strzemiona.">
          <Toggle value={DOWOLNY} className={css.ksztalt} aria-label="Dowolny przekrój, bez belki">
            <ZnakKlockow width={IKONA.wys} height={IKONA.wys} strokeWidth={1.25} aria-hidden /><span>Dowolny</span>
          </Toggle>
        </Dymek>
      ) : null}
    </ToggleGroup>
  );
}

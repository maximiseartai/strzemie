import { useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Copy, Images } from 'lucide-react';
import { NAKLADKA, Przycisk } from '../ui/index.tsx';
import { pelnaNazwa, znajdzRysunki, type Znaleziony } from './rysunki.ts';
import { doZapisu, oddajRysunek, pobierzWszystkie, type Format } from './zapis.ts';
import css from './rysunki.module.css';

interface Props {
  readonly zrodlo: () => SVGSVGElement | HTMLElement | null;
  readonly nazwa: string;
  readonly samZnak?: boolean;
}

type Rysunek = Znaleziony<SVGSVGElement>;

const FORMATY = [{ format: 'png', napis: 'PNG' }, { format: 'svg', napis: 'SVG' }] as const satisfies readonly { format: Format; napis: string }[];

const wPozycjach = (rysunki: readonly Rysunek[]): Map<string, Rysunek[]> => Map.groupBy(rysunki, (r) => r.pozycja);

function Formaty({ nazwa, onZapisz }: { nazwa: string; onZapisz: (format: Format) => void }) {
  return FORMATY.map(({ format, napis }) => <Przycisk key={format} znak={null} aria-label={`${napis}: ${nazwa}`} onClick={() => onZapisz(format)}>{napis}</Przycisk>);
}

function Lista({ rysunki, dokument }: { rysunki: readonly Rysunek[]; dokument: string }) {
  const [pakuje, ustaw] = useState(false);
  const pozycje = [...wPozycjach(rysunki)];

  const wszystkie = async (format: Format): Promise<void> => {
    ustaw(true);
    await pobierzWszystkie(rysunki.map(doZapisu), format, dokument);
    ustaw(false);
  };

  if (rysunki.length === 0) return <p className={css.pusto}>Na tych stronach nie ma rysunków.</p>;

  return (
    <>
      {rysunki.length > 1 ? <div className={css.wiersz} aria-busy={pakuje}><b>{pakuje ? 'Pakuję rysunki' : `Wszystkie, ${rysunki.length}`}</b><Formaty nazwa="wszystkie rysunki" onZapisz={(format) => void wszystkie(format)} /></div> : null}
      {pozycje.map(([pozycja, jej]) => (
        <section key={pozycja} aria-label={pozycja}>
          {pozycje.length > 1 ? <h3 className={css.pozycja}>{pozycja}</h3> : null}
          <ul className={css.lista}>
            {jej.map((r) => (
              <li key={r.nazwa} className={css.wiersz}>
                <span>{r.nazwa}</span>
                <Przycisk znak={Copy} aria-label={`Kopiuj: ${pelnaNazwa(r)}`} onClick={() => void oddajRysunek(doZapisu(r), 'kopiuj')} />
                <Formaty nazwa={pelnaNazwa(r)} onZapisz={(format) => void oddajRysunek(doZapisu(r), format)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function Rysunki({ zrodlo, nazwa, samZnak = false }: Props) {
  const [rysunki, ustaw] = useState<readonly Rysunek[]>([]);

  const zbierz = (otwarte: boolean): void => {
    const korzen = zrodlo();

    if (otwarte && korzen) ustaw(znajdzRysunki(korzen, nazwa) as readonly Rysunek[]);
  };

  return (
    <Popover.Root onOpenChange={zbierz}>
      <Popover.Trigger render={<Przycisk znak={Images} aria-label="Rysunki do pobrania">{samZnak ? undefined : 'Rysunki'}</Przycisk>} />
      <Popover.Portal>
        <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${css.warstwa}`} align="end" sideOffset={6} collisionPadding={8}>
          <Popover.Popup className={`${NAKLADKA.menu} ${css.okno}`} aria-label="Rysunki do pobrania"><Lista rysunki={rysunki} dokument={nazwa} /></Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

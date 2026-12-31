import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Copy, Images } from 'lucide-react';
import notka from '../notka/notka.module.css';
import { NAKLADKA, Przycisk } from '../ui/index.tsx';
import { pelnaNazwa, znajdzRysunki, type Znaleziony } from './rysunki.ts';
import { doZapisu, oddajRysunek, pobierzWszystkie, type Format } from './zapis.ts';
import css from './rysunki.module.css';

type Skad = { readonly zrodlo: () => Element | null; readonly tresc?: never } | { readonly tresc: () => ReactNode; readonly zrodlo?: never };

type Props = Skad & { readonly nazwa: string; readonly samZnak?: boolean };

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

const zbierz = (korzen: Element | null, nazwa: string): readonly Rysunek[] => (korzen ? znajdzRysunki<SVGSVGElement>(korzen, nazwa) : []);

function ZTresci({ children, nazwa }: { children: ReactNode; nazwa: string }) {
  const ukryte = useRef<HTMLDivElement>(null);
  const [rysunki, ustaw] = useState<readonly Rysunek[]>([]);
  useLayoutEffect(() => ustaw(zbierz(ukryte.current, nazwa)), [nazwa]);

  return (
    <>
      <div ref={ukryte} className={css.ukryte} aria-hidden inert><div className={notka.miara} data-rysunek="">{children}</div></div>
      <Lista rysunki={rysunki} dokument={nazwa} />
    </>
  );
}

const TYLKO_POD_PRZYCISKIEM = { side: 'none', align: 'shift', fallbackAxisSide: 'none' } as const;

export function Rysunki({ nazwa, samZnak = false, ...skad }: Props) {
  const [rysunki, ustaw] = useState<readonly Rysunek[]>([]);

  return (
    <Popover.Root onOpenChange={(otwarte) => { if (otwarte && skad.zrodlo) ustaw(zbierz(skad.zrodlo(), nazwa)); }}>
      <Popover.Trigger render={<Przycisk znak={Images} aria-label="Rysunki do pobrania">{samZnak ? undefined : 'Rysunki'}</Przycisk>} />
      <Popover.Portal>
        <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${css.warstwa}`} align="end" sideOffset={6} collisionPadding={8} collisionAvoidance={TYLKO_POD_PRZYCISKIEM}>
          <Popover.Popup className={`${NAKLADKA.menu} ${css.okno}`} aria-label="Rysunki do pobrania">
            {skad.tresc ? <ZTresci nazwa={nazwa}>{skad.tresc()}</ZTresci> : <Lista rysunki={rysunki} dokument={nazwa} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

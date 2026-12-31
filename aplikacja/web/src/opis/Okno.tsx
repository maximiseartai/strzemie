import { useMemo, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { Files, Printer, X } from 'lucide-react';
import notka from '../notka/notka.module.css';
import { formatDaty, pomniejszenie, useSkala } from '../notka/skala.ts';
import { Miara, Strony, usePodzial, type Sekcja } from '../notka/Strony.tsx';
import { useZapis, type Zapis } from '../obliczenia/oznaczenia.ts';
import { NAKLADKA, Przycisk, Segmenty } from '../ui/index.tsx';

export interface CzescOpisu {
  readonly id: string;
  readonly nazwa: string;
}

export interface Wybor {
  readonly wybrane: ReadonlySet<string>;
  readonly pelne: boolean;
  readonly zapisLiter: Zapis;
}

interface Props {
  readonly projekt: string;
  readonly norma?: string | undefined;
  readonly czesci: readonly CzescOpisu[];
  readonly naStart: string | undefined;
  readonly zloz: (wybor: Wybor) => Sekcja[];
}

type Zakres = 'skrot' | 'kroki';

const ZAKRESY = [{ wartosc: 'skrot', etykieta: 'Skrót' }, { wartosc: 'kroki', etykieta: 'Pełne kroki' }] as const satisfies readonly { wartosc: Zakres; etykieta: string }[];

export function OknoOpisu({ onZamknij, ...props }: Props & { onZamknij: () => void }) {
  return (
    <Dialog.Root open onOpenChange={(otwarte) => { if (!otwarte) onZamknij(); }}>
      <Dialog.Portal><Dialog.Popup className={notka.notka}><Zawartosc {...props} /></Dialog.Popup></Dialog.Portal>
    </Dialog.Root>
  );
}

function Zawartosc({ projekt, norma, czesci, naStart, zloz }: Props) {
  const [data] = useState(() => formatDaty.format(new Date()));
  const [zakres, ustawZakres] = useState<Zakres>('skrot');
  const [wybrane, ustawWybrane] = useState<ReadonlySet<string>>(() => new Set(naStart === undefined ? czesci.map((c) => c.id) : [naStart]));
  const zapisLiter = useZapis((s) => s.zapis);
  const sekcje = useMemo(() => zloz({ wybrane, pelne: zakres === 'kroki', zapisLiter }), [zloz, wybrane, zakres, zapisLiter]);
  const { miara, strony } = usePodzial(sekcje);
  const [stol, skala] = useSkala();

  return (
    <>
      <header className={notka.pasek}>
        <Dialog.Title className={notka.tytul}>Opis</Dialog.Title>
        <Popover.Root>
          <Popover.Trigger render={<Przycisk znak={Files} rozwija>Pozycje</Przycisk>} />
          <Popover.Portal>
            <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${notka.nakladka}`} align="end" sideOffset={6} collisionPadding={8}>
              <Popover.Popup className={`${NAKLADKA.menu} ${notka.wiecej}`} aria-label="Pozycje i dokładność">
                <div className={notka.obliczenia}>
                  <Segmenty nazwa="Jak dokładnie" wartosc={zakres} opcje={ZAKRESY} onZmiana={ustawZakres} />
                </div>
                <WyborPozycji czesci={czesci} wybrane={wybrane} onZmiana={ustawWybrane} />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <Przycisk znak={Printer} wariant="glowny" onClick={() => window.print()}>Drukuj</Przycisk>
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij opis" />} />
      </header>
      <div ref={stol} className={notka.stol} tabIndex={0} role="region" aria-label="Podgląd opisu">
        <div className={notka.kartki} data-rysunek="" {...pomniejszenie(skala)}><Strony sekcje={sekcje} strony={strony} projekt={projekt} data={data} norma={norma} /></div>
      </div>
      <Miara ref={miara} sekcje={sekcje} />
    </>
  );
}

function WyborPozycji({ czesci, wybrane, onZmiana }: { czesci: readonly CzescOpisu[]; wybrane: ReadonlySet<string>; onZmiana: (w: ReadonlySet<string>) => void }) {
  const przelacz = (id: string, tak: boolean): void => {
    const nowe = new Set(wybrane);

    if (tak) nowe.add(id);
    else nowe.delete(id);
    onZmiana(nowe);
  };

  return (
    <fieldset className={notka.zakres}>
      <legend className="tylko-czytnik">Które pozycje</legend>
      {czesci.map(({ id, nazwa }) => (
        <label key={id}>
          <input type="checkbox" checked={wybrane.has(id)} onChange={(e) => przelacz(id, e.target.checked)} />{nazwa}
        </label>
      ))}
    </fieldset>
  );
}

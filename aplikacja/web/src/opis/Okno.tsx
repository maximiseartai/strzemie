import { useMemo, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { Files, X } from 'lucide-react';
import { PrzyciskWorda } from '../docx/Przycisk.tsx';
import { DoDopisania } from './DoDopisania.tsx';
import type { PunktyPozycji } from './koniec.tsx';
import { Rysunki } from '../druk/Rysunki.tsx';
import { PolaTytulowej } from '../druk/PolaTytulowej.tsx';
import { zeStronaTytulowa } from '../druk/StronaTytulowa.tsx';
import { useTytulowa } from '../druk/tytulowa.ts';
import { A4_PION, PodgladDruku, PrzyciskDruku } from '../druk/Podglad.tsx';
import notka from '../notka/notka.module.css';
import { formatDaty, useSkala } from '../notka/skala.ts';
import { Miara, Strony, usePodzial, type Sekcja } from '../notka/Strony.tsx';
import { useZapis, type Zapis } from '../obliczenia/oznaczenia.ts';
import { useDokument } from '../stan/dokument.ts';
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
  readonly norma: string;
  readonly czesci: readonly CzescOpisu[];
  readonly naStart: string | undefined;
  readonly liczy: boolean;
  readonly zloz: (wybor: Wybor) => Sekcja[];
  readonly doDopisania: (wybrane: ReadonlySet<string>) => readonly PunktyPozycji[];
}

type Zakres = 'decydujace' | 'wszystkie';

const ZAKRESY = [{ wartosc: 'decydujace', etykieta: 'Decydujące kroki' }, { wartosc: 'wszystkie', etykieta: 'Wszystkie kroki' }] as const satisfies readonly { wartosc: Zakres; etykieta: string }[];

export function OknoOpisu({ onZamknij, ...props }: Props & { onZamknij: () => void }) {
  return (
    <Dialog.Root open onOpenChange={(otwarte) => { if (!otwarte) onZamknij(); }}>
      <Dialog.Portal><Dialog.Popup className={notka.notka}><Zawartosc {...props} /></Dialog.Popup></Dialog.Portal>
    </Dialog.Root>
  );
}

function Zawartosc({ projekt, norma, czesci, naStart, liczy, zloz, doDopisania }: Props) {
  const [dzisiaj] = useState(() => formatDaty.format(new Date()));
  const { dane, data } = useTytulowa(projekt, dzisiaj);
  const [zakres, ustawZakres] = useState<Zakres>('decydujace');
  const [wybrane, ustawWybrane] = useState<ReadonlySet<string>>(() => new Set(naStart === undefined ? czesci.map((c) => c.id) : [naStart]));
  const zapisLiter = useZapis((s) => s.zapis);
  const tresc = useMemo(() => zloz({ wybrane, pelne: zakres === 'wszystkie', zapisLiter }), [zloz, wybrane, zakres, zapisLiter]);
  const sekcje = useMemo(() => zeStronaTytulowa(tresc, projekt, dane, data), [tresc, projekt, dane, data]);
  const caly = useDokument((d) => d.tresc);
  const wersja = useMemo(() => ({ caly, wybrane, zakres, zapisLiter, dane, data }), [caly, wybrane, zakres, zapisLiter, dane, data]);
  const { miara, strony, gotowy } = usePodzial(sekcje);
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
        <PolaTytulowej nazwa="Strona tytułowa" projekt={projekt} dane={dane} data={data} />
        <DoDopisania lista={doDopisania(wybrane)} />
        <PrzyciskWorda miara={miara} sekcje={sekcje} nazwa={projekt} norma={norma} gotowy={gotowy && !liczy} />
        <Rysunki zrodlo={() => miara.current} nazwa={projekt} />
        <PrzyciskDruku nazwa={projekt} />
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij opis" />} />
      </header>
      <PodgladDruku ref={stol} nazwa="Podgląd opisu" kartka={A4_PION} skala={skala} wersja={wersja} gotowy={gotowy && !liczy} klasaStolu={notka.stol} klasaKartek={notka.kartki}>
        <Strony sekcje={sekcje} strony={strony} projekt={projekt} data={data} norma={norma} />
      </PodgladDruku>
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

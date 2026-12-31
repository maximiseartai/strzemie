import { useMemo, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { Files, Printer, X } from 'lucide-react';
import notka from '../notka/notka.module.css';
import { formatDaty, SZER_TRESCI, useSkala } from '../notka/skala.ts';
import { useZapis, type Zapis } from '../obliczenia/oznaczenia.ts';
import { sekcjaAgenta } from '../notka/agent.tsx';
import { Kawalki, Miara, Strony, usePodzial, type Sekcja } from '../notka/Strony.tsx';
import { useTeczka } from '../stan/teczka.ts';
import { NAKLADKA, Przycisk, Segmenty } from '../ui/index.tsx';
import { doDopisania } from './brakuje.ts';
import { sekcjePozycji } from './pozycja.tsx';
import { opisStropu, type OpisStropu } from './tresc.ts';
import { Zalozenia } from './Zalozenia.tsx';
import css from './opis.module.css';

const ZALOZENIA = 'zalozenia';

type Zakres = 'skrot' | 'kroki';

export default function Opis({ onZamknij }: { onZamknij: () => void }) {
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onZamknij(); }}>
      <Dialog.Portal><Dialog.Popup className={notka.notka}><Zawartosc /></Dialog.Popup></Dialog.Portal>
    </Dialog.Root>
  );
}

function Zawartosc() {
  const o = opisStropu(useTeczka((s) => s.teczka)!);
  const [data] = useState(() => formatDaty.format(new Date()));
  const [zakres, ustawZakres] = useState<Zakres>('skrot');
  const [wybrane, ustawWybrane] = useState<ReadonlySet<string>>(() => new Set([ZALOZENIA, ...o.pozycje.map((p) => p.element.id)]));
  const zapisLiter = useZapis((s) => s.zapis);
  const sekcje = useMemo(() => zlozSekcje(o, wybrane, zakres === 'kroki', zapisLiter), [o, wybrane, zakres, zapisLiter]);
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
                  <Segmenty nazwa="Jak dokładnie" wartosc={zakres} opcje={[{ wartosc: 'skrot', etykieta: 'Skrót' }, { wartosc: 'kroki', etykieta: 'Pełne kroki' }]} onZmiana={ustawZakres} />
                </div>
                <WyborPozycji o={o} wybrane={wybrane} onZmiana={ustawWybrane} />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <Przycisk znak={Printer} wariant="glowny" onClick={() => window.print()}>Drukuj</Przycisk>
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij opis" />} />
      </header>
      <div ref={stol} className={notka.stol} tabIndex={0} role="region" aria-label="Podgląd opisu">
        <div className={notka.kartki} data-rysunek="" style={{ zoom: skala }}><Strony sekcje={sekcje} strony={strony} projekt={o.t.nazwa} data={data} /></div>
      </div>
      <Miara ref={miara} sekcje={sekcje} />
    </>
  );
}

function WyborPozycji({ o, wybrane, onZmiana }: { o: OpisStropu; wybrane: ReadonlySet<string>; onZmiana: (w: ReadonlySet<string>) => void }) {
  const pozycje = [{ id: ZALOZENIA, nazwa: 'Założenia' }, ...o.pozycje.map((p) => ({ id: p.element.id, nazwa: `Poz. ${p.nr}. ${p.nazwa}` }))];
  return (
    <fieldset className={notka.zakres}>
      <legend className="tylko-czytnik">Które pozycje</legend>
      {pozycje.map(({ id, nazwa }) => (
        <label key={id}>
          <input type="checkbox" checked={wybrane.has(id)} onChange={(e) => { const nowe = new Set(wybrane); if (e.target.checked) nowe.add(id); else nowe.delete(id); onZmiana(nowe); }} />{nazwa}
        </label>
      ))}
    </fieldset>
  );
}

function zlozSekcje(o: OpisStropu, wybrane: ReadonlySet<string>, pelne: boolean, zapisLiter: Zapis): Sekcja[] {
  return [
    ...(wybrane.has(ZALOZENIA) ? [
      { klucz: 'tytul', tytul: null, tresc: <Kawalki><div className={notka.tytulowa}><h1>{o.t.nazwa}</h1></div></Kawalki> },
      { klucz: ZALOZENIA, tytul: '0. Założenia', tresc: <Zalozenia o={o} szerokosc={SZER_TRESCI} /> },
    ] : []),
    ...o.pozycje.filter((p) => wybrane.has(p.element.id)).flatMap((p) => sekcjePozycji({ o, p, pelne, zapisLiter, szerokosc: SZER_TRESCI })),
    ...sekcjaAgenta(o.t.agent),
    {
      klucz: 'brakuje', tytul: 'Czego program nie sprawdził i co trzeba dopisać samemu', odNowejStrony: true,
      tresc: <Kawalki>{doDopisania(o, wybrane).map((d) => <div key={d.tytul} className={css.dopisz}><h3>{d.tytul}</h3><ul>{d.punkty.map((q) => <li key={q}>{q}</li>)}</ul></div>)}</Kawalki>,
    },
  ];
}

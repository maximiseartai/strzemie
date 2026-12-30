/** Wybór wersji, gdy projekt zapisano w międzyczasie w innym oknie. Bez wyboru zapis stoi, więc okna nie da się po prostu zamknąć. */
import { Dialog } from '@base-ui/react/dialog';
import type { Projekt } from '@strzemie/silnik';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk } from '../ui/index.tsx';
import type { ZapisanyProjekt } from './klient.ts';
import { kiedy } from './Projekty.tsx';
import { rozwiazKonflikt, useZapis } from './zapis.ts';
import css from './okno.module.css';

/** Część belki pokazywana w porównaniu wersji. */
export interface Cecha {
  nazwa: string;
  wartosc: (p: Projekt) => unknown;
  opis: (p: Projekt) => string;
}

export function Konflikt({ cechy }: { cechy: readonly Cecha[] }) {
  const konflikt = useZapis((s) => s.konflikt);
  return (
    <Dialog.Root open={konflikt !== null}>
      <Dialog.Portal>
        <Dialog.Backdrop className={css.tlo} />
        <Dialog.Popup className={css.okno}>
          {konflikt ? <Tresc konflikt={konflikt} cechy={cechy} /> : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Tresc({ konflikt, cechy }: { konflikt: ZapisanyProjekt; cechy: readonly Cecha[] }) {
  const moja = useProjekt((s) => s.projekt);
  const rozne = cechy.filter((c) => JSON.stringify(c.wartosc(moja)) !== JSON.stringify(c.wartosc(konflikt.projekt)));
  return (
    <>
      <div className={css.naglowek}>
        <Dialog.Title>Która wersja ma zostać?</Dialog.Title>
      </div>
      <Dialog.Description className={css.wstep}>
        Ten projekt zapisano w innym oknie ({kiedy(konflikt.zmieniono)}). Twoje zmiany nie są jeszcze zapisane.
      </Dialog.Description>
      <table className={css.porownanie}>
        <thead>
          <tr><th scope="col"><span className="tylko-czytnik">Część belki</span></th><th scope="col">Twoja</th><th scope="col">Nowsza</th></tr>
        </thead>
        <tbody>
          {rozne.map((c) => {
            const [a, b] = [c.opis(moja), c.opis(konflikt.projekt)];
            return (
              <tr key={c.nazwa}>
                <th scope="row">{c.nazwa}</th>
                {a === b ? <td colSpan={2}>{a}, różnice w szczegółach</td> : <><td>{a}</td><td>{b}</td></>}
              </tr>
            );
          })}
          {rozne.length === 0 ? <tr><td colSpan={3}>Obie wersje mają te same dane.</td></tr> : null}
        </tbody>
      </table>
      <div className={css.stopka}>
        <Przycisk znak={Check} wariant="glowny" onClick={() => void rozwiazKonflikt('moja')}>Zostaw moją</Przycisk>
        <Przycisk znak={RefreshCw} onClick={() => void rozwiazKonflikt('nowsza')}>Weź nowszą</Przycisk>
        <Przycisk znak={Copy} onClick={() => void rozwiazKonflikt('obie')}>Zapisz moją jako kopię</Przycisk>
      </div>
    </>
  );
}

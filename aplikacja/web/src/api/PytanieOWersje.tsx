import { Dialog } from '@base-ui/react/dialog';
import { Check, Copy, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Przycisk } from '../ui/index.tsx';
import css from './okno.module.css';

export interface Roznica {
  readonly nazwa: string;
  readonly a: string;
  readonly b: string;
}

interface SlowaPytania {
  readonly wstep: string;
  readonly czesc: string;
  readonly druga: string;
  readonly wezDruga: string;
}

interface PropsPytania {
  readonly slowa: SlowaPytania;
  readonly rozne: readonly Roznica[];
  readonly onMoja: () => void;
  readonly onDruga: () => void;
  readonly onObie: () => void;
}

export function PytanieOWersje({ slowa: { wstep, czesc, druga, wezDruga }, rozne, onMoja, onDruga, onObie }: PropsPytania) {
  return (
    <>
      <div className={css.naglowek}>
        <Dialog.Title>Która wersja ma zostać?</Dialog.Title>
      </div>
      <Dialog.Description className={css.wstep}>{wstep}</Dialog.Description>
      <table className={css.porownanie}>
        <thead>
          <tr><th scope="col"><span className="tylko-czytnik">{czesc}</span></th><th scope="col">Twoja</th><th scope="col">{druga}</th></tr>
        </thead>
        <tbody>
          {rozne.map(({ nazwa, a, b }) => (
            <tr key={nazwa}>
              <th scope="row">{nazwa}</th>
              {a === b ? <td colSpan={2}>{a}, różnice w szczegółach</td> : <><td>{a}</td><td>{b}</td></>}
            </tr>
          ))}
          {rozne.length === 0 ? <tr><td colSpan={3}>Obie wersje mają te same dane.</td></tr> : null}
        </tbody>
      </table>
      <div className={css.stopka}>
        <Przycisk znak={Check} wariant="glowny" onClick={onMoja}>Zostaw moją</Przycisk>
        <Przycisk znak={RefreshCw} onClick={onDruga}>{wezDruga}</Przycisk>
        <Przycisk znak={Copy} onClick={onObie}>Zapisz moją jako kopię</Przycisk>
      </div>
    </>
  );
}

export function OknoPytania({ otwarte, children }: { readonly otwarte: boolean; readonly children: ReactNode }) {
  return (
    <Dialog.Root open={otwarte}>
      <Dialog.Portal>
        <Dialog.Backdrop className={css.tlo} />
        <Dialog.Popup className={css.okno}>{children}</Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Objaśnienia pojęć na rysunku. Jeden dymek dla wszystkich pojęć, otwiera się po najechaniu, dotknięciu i z klawiatury. */
import type { ReactNode } from 'react';
import { Popover } from '@base-ui/react/popover';
import { NAKLADKA } from '../ui/index.tsx';
import css from './przekroj.module.css';

export interface Objasnienie {
  tytul: string;
  tresc: string;
}

interface PropsPojecia extends Objasnienie {
  uchwyt: UchwytDymkow;
  wTekscie?: boolean;
  /** Nazwa dla czytnika, gdy pojęcie jest samą linią. Gdzie indziej nazwą jest to, co widać. */
  nazwa?: string;
  /** Ta sama litera stoi już gdzie indziej, więc tu objaśnia ją tylko dotknięcie i najechanie. */
  powtorzone?: boolean;
  children: ReactNode;
}

export type UchwytDymkow = Popover.Handle<Objasnienie>;
export const utworzUchwyt = (): UchwytDymkow => Popover.createHandle<Objasnienie>();

/** Pojęcie z objaśnieniem. Domyślnie część rysunku SVG, z `wTekscie` zwykły przycisk w tabeli. */
export function Pojecie({ uchwyt, tytul, tresc, wTekscie = false, nazwa, powtorzone = false, children }: PropsPojecia) {
  return (
    <Popover.Trigger
      handle={uchwyt}
      payload={{ tytul, tresc }}
      openOnHover
      delay={200}
      nativeButton={wTekscie}
      aria-label={nazwa}
      aria-description={`${tytul}, objaśnienie`}
      {...(powtorzone ? { tabIndex: -1 } : {})}
      render={wTekscie ? <button type="button" className={css.pojecieWTekscie} /> : <g className={css.pojecie} />}
    >
      {children}
    </Popover.Trigger>
  );
}

export function Dymki({ uchwyt }: { uchwyt: UchwytDymkow }) {
  return (
    <Popover.Root handle={uchwyt}>
      {({ payload }) => (
        <Popover.Portal>
          <Popover.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} side="left" sideOffset={20} collisionPadding={8}>
            <Popover.Popup className={NAKLADKA.dymek} initialFocus={false}>
              <Popover.Title>{payload?.tytul}</Popover.Title>
              <Popover.Description>{payload?.tresc}</Popover.Description>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      )}
    </Popover.Root>
  );
}

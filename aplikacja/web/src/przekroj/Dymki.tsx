/** Objaśnienia pojęć na rysunku. Jeden dymek dla wszystkich pojęć, otwiera się po najechaniu, dotknięciu i z klawiatury. */
import type { ReactNode } from 'react';
import { Popover } from '@base-ui/react/popover';
import { NAKLADKA } from '../ui/index.tsx';
import css from './przekroj.module.css';

export interface Objasnienie {
  tytul: string;
  tresc: string;
}

export type UchwytDymkow = Popover.Handle<Objasnienie>;
export const utworzUchwyt = (): UchwytDymkow => Popover.createHandle<Objasnienie>();

/** Pojęcie z objaśnieniem. Domyślnie część rysunku SVG, z `wTekscie` zwykły przycisk w tabeli. */
export function Pojecie({ uchwyt, tytul, tresc, wTekscie = false, children }: Objasnienie & { uchwyt: UchwytDymkow; wTekscie?: boolean; children: ReactNode }) {
  return (
    <Popover.Trigger
      handle={uchwyt}
      payload={{ tytul, tresc }}
      openOnHover
      delay={200}
      nativeButton={wTekscie}
      aria-label={`${tytul}, objaśnienie`}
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
          <Popover.Positioner className={NAKLADKA.warstwa} side="left" sideOffset={20} collisionPadding={8}>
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

/** Litera albo nazwa z objaśnieniem w dymku. Otwiera się po najechaniu, dotknięciu i z klawiatury, więc na ekranie nie musi stać żadne zdanie. */
import type { ReactNode } from 'react';
import { Popover } from '@base-ui/react/popover';
import { NAKLADKA } from '../ui/index.tsx';
import css from './pojecie.module.css';

export function Pojecie({ tytul, tresc, children }: { tytul: string; tresc: ReactNode; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger openOnHover delay={200} aria-description={`${tytul}, objaśnienie`} render={<button type="button" className={css.pojecie} />}>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} side="top" align="start" sideOffset={6} collisionPadding={8}>
          <Popover.Popup className={NAKLADKA.dymek} initialFocus={false}>
            <Popover.Title className={css.tytul}>{tytul}</Popover.Title>
            <Popover.Description render={<div />}>{tresc}</Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

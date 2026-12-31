import { lazy, Suspense } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Images } from 'lucide-react';
import { NAKLADKA, Przycisk } from '../ui/index.tsx';
import type { Skad } from './ListaRysunkow.tsx';
import css from './rysunki.module.css';

const ListaRysunkow = lazy(() => import('./ListaRysunkow.tsx'));

type Props = Skad & { readonly nazwa: string; readonly samZnak?: boolean };

const TYLKO_POD_PRZYCISKIEM = { side: 'none', align: 'shift', fallbackAxisSide: 'none' } as const;

export function Rysunki({ samZnak = false, ...skad }: Props) {
  return (
    <Popover.Root>
      <Popover.Trigger render={<Przycisk znak={Images} aria-label="Rysunki do pobrania">{samZnak ? undefined : 'Rysunki'}</Przycisk>} />
      <Popover.Portal>
        <Popover.Positioner positionMethod="fixed" className={`${NAKLADKA.warstwa} ${css.warstwa}`} align="end" sideOffset={6} collisionPadding={8} collisionAvoidance={TYLKO_POD_PRZYCISKIEM}>
          <Popover.Popup className={`${NAKLADKA.menu} ${css.okno}`} aria-label="Rysunki do pobrania"><Suspense fallback={null}><ListaRysunkow {...skad} /></Suspense></Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

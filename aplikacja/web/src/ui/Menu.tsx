import { Children, isValidElement, useState, type ComponentProps, type ReactNode } from 'react';
import { Menu } from '@base-ui/react/menu';
import { NAKLADKA } from './nakladka.ts';

type Pozycje = ReturnType<typeof Children.toArray>;

const klucz = (pozycja: Pozycje[number]): string | null => (isValidElement(pozycja) ? pozycja.key : null);

export function StojacePozycje({ otwarte, children }: { readonly otwarte: boolean; readonly children: ReactNode }): ReactNode {
  const teraz = Children.toArray(children);
  const [przyOtwarciu, zapamietaj] = useState<Pozycje | null>(null);

  if (otwarte !== (przyOtwarciu !== null)) zapamietaj(otwarte ? teraz : null);

  return (przyOtwarciu ?? teraz).map((pozycja) => teraz.find((nowa) => klucz(nowa) !== null && klucz(nowa) === klucz(pozycja)) ?? pozycja);
}

const fokusJestWNowejWarstwie = (): boolean => (document.activeElement?.closest('[role="menu"][data-open], [role="listbox"][data-open], [role="dialog"][data-open]') ?? null) !== null;

interface PropsListyMenu extends Pick<ComponentProps<typeof Menu.Positioner>, 'align' | 'side'> {
  readonly wyglad?: string | undefined;
  readonly fokusPo?: () => HTMLElement | boolean;
  readonly children: ReactNode;
}

export function ListaMenu({ align = 'start', side = 'bottom', wyglad, fokusPo, children }: PropsListyMenu) {
  return (
    <Menu.Portal>
      <Menu.Positioner className={NAKLADKA.warstwa} positionMethod="fixed" sideOffset={4} side={side} align={align}>
        <Menu.Popup
          className={[NAKLADKA.menu, wyglad].filter(Boolean).join(' ')}
          finalFocus={fokusPo && (() => (fokusJestWNowejWarstwie() ? false : fokusPo()))}
          render={(warstwa, { open }) => <div {...warstwa}><StojacePozycje otwarte={open}>{children}</StojacePozycje></div>}
        />
      </Menu.Positioner>
    </Menu.Portal>
  );
}

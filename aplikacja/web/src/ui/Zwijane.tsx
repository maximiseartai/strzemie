import type { ComponentProps } from 'react';
import { Accordion } from '@base-ui/react/accordion';
import { Collapsible } from '@base-ui/react/collapsible';

import css from './zwijane.module.css';

type ZWlasnaKlasa<P> = Omit<P, 'className'> & { readonly className?: string | undefined };

const klasa = (wlasna = ''): string => `${css.tresc} ${wlasna}`.trim();

function Tresc({ className, ...reszta }: ZWlasnaKlasa<ComponentProps<typeof Collapsible.Panel>>) {
  return <Collapsible.Panel {...reszta} className={klasa(className)} />;
}

function TrescPozycji({ className, ...reszta }: ZWlasnaKlasa<ComponentProps<typeof Accordion.Panel>>) {
  return <Accordion.Panel {...reszta} className={klasa(className)} />;
}

export const Zwijane = { Calosc: Collapsible.Root, Naglowek: Collapsible.Trigger, Tresc } as const;

export const ListaZwijanych = { Calosc: Accordion.Root, Pozycja: Accordion.Item, Tytul: Accordion.Header, Naglowek: Accordion.Trigger, Tresc: TrescPozycji } as const;

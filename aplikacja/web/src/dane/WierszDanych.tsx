import type { ReactNode } from 'react';

import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronRight, TriangleAlert } from 'lucide-react';

import { Dymek, KRESKA } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import css from './dane.module.css';

interface Props {
  znak: Znak;
  nazwa: string;
  streszczenie: string;
  uwag?: number;
  otwarty?: boolean | undefined;
  onZmiana?: ((otwarty: boolean) => void) | undefined;
  klawisze?: readonly [string, string?];
  idGrupy?: string;
  idPrzycisku?: string;
  children: ReactNode;
}

export function WierszDanych({ znak: ZnakWiersza, nazwa, streszczenie, uwag = 0, otwarty, onZmiana, klawisze, idGrupy, idPrzycisku, children }: Props) {
  const przycisk = (
    <Collapsible.Trigger id={idPrzycisku} className={css.przelacznikGrupy} aria-keyshortcuts={klawisze?.join(' ')}>
      <ZnakWiersza className={css.znakGrupy} strokeWidth={KRESKA} aria-hidden />
      <span className={css.nazwaGrupy}>{nazwa}</span>
      {uwag > 0 ? <TriangleAlert size={16} aria-label={`uwagi: ${uwag}`} className={css.znakUwagi} /> : null}
      <span className={css.streszczenie}>{streszczenie}</span>
      <ChevronRight size={16} className={css.strzalka} aria-hidden />
    </Collapsible.Trigger>
  );

  return (
    <Collapsible.Root render={<section data-grupa={idGrupy} />} open={otwarty} onOpenChange={onZmiana}>
      <h2 className={css.naglowekGrupy}>{klawisze ? <Dymek tresc={`Klawisz ${klawisze[0]}`}>{przycisk}</Dymek> : przycisk}</h2>
      <Collapsible.Panel className={css.panelGrupy}>
        <div className={css.trescGrupy} data-tresc="">{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

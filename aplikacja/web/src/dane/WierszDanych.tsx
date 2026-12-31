import type { ReactNode } from 'react';

import { ChevronRight, TriangleAlert } from 'lucide-react';

import { Dymek, KRESKA } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import { Zwijane } from '../ui/Zwijane.tsx';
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
    <Zwijane.Naglowek id={idPrzycisku} className={css.przelacznikGrupy} aria-keyshortcuts={klawisze?.join(' ')}>
      <ZnakWiersza className={css.znakGrupy} strokeWidth={KRESKA} aria-hidden />
      <span className={css.opisGrupy}>
        <span className={css.nazwaGrupy}>
          {nazwa}
          {uwag > 0 ? <TriangleAlert size={16} aria-label={`uwagi: ${uwag}`} className={css.znakUwagi} /> : null}
        </span>
        <span className={css.streszczenie} data-streszczenie="">{streszczenie}</span>
      </span>
      <ChevronRight size={16} className={css.strzalka} aria-hidden />
    </Zwijane.Naglowek>
  );

  return (
    <Zwijane.Calosc render={<section data-grupa={idGrupy} />} open={otwarty} onOpenChange={onZmiana}>
      <h2 className={css.naglowekGrupy}>{klawisze ? <Dymek tresc={`Klawisz ${klawisze[0]}`}>{przycisk}</Dymek> : przycisk}</h2>
      <Zwijane.Tresc>
        <div className={css.trescGrupy} data-tresc="">{children}</div>
      </Zwijane.Tresc>
    </Zwijane.Calosc>
  );
}

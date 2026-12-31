import type { ReactNode } from 'react';
import { useWidoczneWiersze } from './Strony.tsx';
import css from './notka.module.css';

const NAJDLUZSZA_W_CALOSCI = 8;

export interface TrescTabeli {
  readonly nazwa: string;
  readonly naglowek: ReactNode;
  readonly wiersze: readonly ReactNode[];
  readonly dopisek?: string;
  readonly klasa?: string | undefined;
  readonly warunki?: boolean;
}

export function TabelaNaKartki({ nazwa, naglowek, wiersze, dopisek, klasa, warunki = false }: TrescTabeli) {
  const { od, do: dokad } = useWidoczneWiersze();
  const jestKoniec = dokad === undefined;

  return (
    <div>
      {nazwa ? <h3>{od > 0 ? `${nazwa}, ciąg dalszy` : nazwa}</h3> : null}
      <table aria-label={nazwa || undefined} className={klasa ? `${css.tabela} ${klasa}` : css.tabela} data-warunki={warunki || undefined} data-dzielona={wiersze.length > NAJDLUZSZA_W_CALOSCI || undefined}>
        <thead>{naglowek}</thead><tbody>{wiersze.slice(od, dokad)}</tbody>
      </table>
      {dopisek && jestKoniec ? <p className={css.dopisek}>{dopisek}</p> : null}
    </div>
  );
}

import type { Miejsce } from '@strzemie/obrona';
import type { Uklad } from '@strzemie/uklady';
import { otworzSlupRamy } from '../slup/otworz.ts';
import { otworzPret } from '../stan/uklad.ts';
import { pokazObliczenia, useWidok } from '../stan/widok.ts';
import { otworzStopeRamy } from '../stopa/otworz.ts';
import { otwartyPret } from '../uklad/otwarty-pret.ts';

const BEZ_ZAZNACZEN = { panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null } as const;

function otworzRygiel(u: Uklad, id: string): void {
  const otwarty = otwartyPret(u, id);
  const { widok } = useWidok.getState();

  otworzPret({
    ...otwarty,
    zamknij: () => {
      otwarty.zamknij();
      useWidok.setState({ ...BEZ_ZAZNACZEN, strona: 'obrona', widok });
    },
  });
}

export function pokazWObliczeniach(u: Uklad, { element, idElementu }: Miejsce, dzial: string): void {

  if (element === 'snieg') {
    useWidok.setState({ ...BEZ_ZAZNACZEN, strona: 'belka', widok: 'klimat' });

    return;
  }

  if (element === 'rygiel') otworzRygiel(u, idElementu);
  else if (element === 'slup') otworzSlupRamy(idElementu);
  else otworzStopeRamy(idElementu);

  useWidok.setState({ ...BEZ_ZAZNACZEN });
  pokazObliczenia(dzial);
}

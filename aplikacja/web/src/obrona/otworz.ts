import type { Miejsce } from '@strzemie/obrona';
import type { Uklad } from '@strzemie/uklady';
import { otworzSlupRamy } from '../slup/otworz.ts';
import { otworzPret } from '../stan/uklad.ts';
import { pokazObliczenia, useWidok, WYMIAROWANIE } from '../stan/widok.ts';
import { otworzStopeRamy } from '../stopa/otworz.ts';
import { otwartyPret } from '../uklad/otwarty-pret.ts';

const BEZ_ZAZNACZEN = { panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null } as const;

export const dzialWObliczeniach = ({ element, dzial }: Pick<Miejsce, 'element' | 'dzial'>): string => (element === 'rygiel' && dzial.startsWith('zbrojenie/') ? WYMIAROWANIE : dzial.split('/')[0]!);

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

export function pokazWObliczeniach(u: Uklad, miejsce: Miejsce): void {
  const { element, idElementu } = miejsce;

  if (element === 'snieg') {
    useWidok.setState({ ...BEZ_ZAZNACZEN, strona: 'belka', widok: 'klimat' });

    return;
  }

  if (element === 'rygiel') otworzRygiel(u, idElementu);
  else if (element === 'slup') otworzSlupRamy(idElementu);
  else otworzStopeRamy(idElementu);

  useWidok.setState({ ...BEZ_ZAZNACZEN });
  pokazObliczenia(dzialWObliczeniach(miejsce));
}

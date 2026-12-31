import type { Miejsce } from '@strzemie/obrona';
import type { Uklad } from '@strzemie/uklady';
import { otworzSlupRamy } from '../slup/otworz.ts';
import { pokazObliczenia, useWidok } from '../stan/widok.ts';
import { otworzStopeRamy } from '../stopa/otworz.ts';
import { otworzRygiel } from '../uklad/otwarty-pret.ts';

const BEZ_ZAZNACZEN = { panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null } as const;

function otworzRygielZObrony(id: string): void {
  const { widok } = useWidok.getState();
  otworzRygiel(id, { powrot: () => useWidok.setState({ ...BEZ_ZAZNACZEN, strona: 'obrona', widok }) });
}

export function pokazWObliczeniach(u: Uklad, { element, idElementu }: Miejsce, dzial: string): void {

  if (element === 'snieg') {
    useWidok.setState({ ...BEZ_ZAZNACZEN, strona: 'belka', widok: 'klimat' });

    return;
  }

  if (element === 'rygiel') otworzRygielZObrony(idElementu);
  else if (element === 'slup') otworzSlupRamy(idElementu);
  else otworzStopeRamy(idElementu);

  useWidok.setState({ ...BEZ_ZAZNACZEN });
  pokazObliczenia(dzial);
}

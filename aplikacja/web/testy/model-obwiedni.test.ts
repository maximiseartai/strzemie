import type { StanKombinacji } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { afterEach, expect, it, vi } from 'vitest';

import { useUklad } from '../src/stan/uklad.ts';
import { policzObwiednie, type Obwiednie } from '../src/uklad/obwiednia.ts';
import { useObwiednie, type UmowaObwiedni } from '../src/uklad/useWidziany.ts';
import { numerPytania, opisStanu, ponumerowane, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => vi.unstubAllGlobals());

const NA_DUZA_RAME = 500;

const powtorz = <T>(lista: readonly T[]): T[] => Array.from({ length: NA_DUZA_RAME }).flatMap(() => [...lista]);

it('obwiednia: duża rama w tle chodzi tymi samymi drogami co model', async () => {
  const mala = zbudujZaczatek('projekt');
  const stan: StanKombinacji = 'sgn';
  const wzor = policzObwiednie(mala, stan) ?? expect.fail('mała rama ma obwiednię');
  const watki = reczneWatki<UmowaObwiedni['pytanie'], Obwiednie | null>();
  let sesja = 0;

  await przejdzDrogi('obwiednia', (): Swiat => {
    sesja += 1;
    useUklad.setState({ sesja });
    const ramy = ponumerowane((): Uklad => ({ ...mala, prety: powtorz(mala.prety) }));
    const obwiednie = ponumerowane((): Obwiednie => ({ ...wzor, skrajne: powtorz(wzor.skrajne) }));
    const strona = zamontuj((u: Uklad) => useObwiednie(u, true));
    let pytanie: number | null = null;

    const ekran = (): string => {
      const o = strona.widac();

      if (o === null) return `nieudane ${pytanie}`;

      return o === undefined || o === 'liczy' ? 'liczy' : `liczba ${numerPytania(obwiednie, o)}`;
    };

    const oddaj = (): void => watki.liczacy().oddaj(({ u }) => pytanieNr(obwiednie, numerPytania(ramy, u)));

    return {
      Zmieniasz: (q) => {
        pytanie = q;
        strona.zmien(pytanieNr(ramy, q));
      },
      PrzychodziCalosc: () => naEkranie(oddaj),
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().map(({ u }) => numerPytania(ramy, u)).join(', ')),
      posprzataj: () => {
        while (watki.czekaja().length > 0) naEkranie(oddaj);
        strona.odmontuj();
      },
    };
  });
});

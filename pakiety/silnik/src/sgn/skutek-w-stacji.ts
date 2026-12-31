import type { Model } from '../model.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { momentW } from '../statyka/moment-podporowy.ts';
import type { Tablica } from '../wyniki.ts';
import { jestZPrawej, kotwica } from './miejsce.ts';
import { MOMENT, MOMENT_W_BOK, SILA_PODLUZNA, tyleSamo, type ObciazonaBelka, type Skutek } from './skutek-obciazen.ts';

function miejsceWModelu({ x }: Pick<Model, 'x'>, stacja: number): number {
  const miejsce = x[stacja];

  if (miejsce === undefined) throw new Error(`Belka nie ma stacji ${stacja}.`);

  return miejsce;
}

function wartoscW(x: Tablica, wartosci: Tablica, v: number, zPrawej: boolean): number | undefined {
  const stacja = zPrawej ? x.lastIndexOf(v) : x.indexOf(v);

  return stacja < 0 ? undefined : wartosci[stacja];
}

export type SilaWStacji = 'M' | 'Mbok' | 'N';

const WIELKOSCI = { M: MOMENT, Mbok: MOMENT_W_BOK, N: SILA_PODLUZNA } as const;

const jednakowaWszedzie = (przypadki: readonly Przypadek[]): boolean => przypadki.every(({ sily: { N } }) => !N || N.every((v) => tyleSamo(v, N[0] ?? 0)));

export function skutekWStacji({ model, przypadki }: ObciazonaBelka, stacja: number, pole: SilaWStacji): Skutek {
  const x = miejsceWModelu(model, stacja);
  const zPrawej = jestZPrawej(model, stacja);
  const gdzie = kotwica(model, x);

  return {
    wielkosc: WIELKOSCI[pole], przekroj: pole === 'N' && jednakowaWszedzie(przypadki) ? null : { gdzie, x }, udzial: null,
    wModelu: (m) => {
      const v = gdzie.wModelu(m);

      return ({ sily }) => {
        const [wartosci, nachylenie] = pole === 'M' ? [sily.M, sily.V] : pole === 'Mbok' ? [sily.bok?.M, sily.bok?.V] : [sily.N, null];

        if (!wartosci) return 0;

        return wartoscW(m.x, wartosci, v, zPrawej) ?? (nachylenie ? momentW(m.x, wartosci, nachylenie, v) : Number.NaN);
      };
    },
  };
}

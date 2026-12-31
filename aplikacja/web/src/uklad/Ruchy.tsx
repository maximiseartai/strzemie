import { useMemo } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { useUklad } from '../stan/uklad.ts';
import { jestZelbetowy, pret } from '@strzemie/edycja/uklad';
import { jestDuza } from './obwiednia.ts';
import { ruchyWezla, stanUgiec, ugieciePreta, Z_KOMBINACJI_UZYTKOWANIA } from './ruchy.ts';
import { useWidziany } from './useWidziany.ts';
import { jestObliczona, type Obliczona } from './wynik.ts';
import css from './pasek.module.css';

const BEZ_RYS = 'Liczone sprężyście, bez rys w betonie. W zarysowanym pręcie jest większe i takie policzy pręt otwarty jak belka.';

function useGotowy(u: Uklad): Obliczona | null {
  const { wynik } = useWidziany(u);
  const czeka = useUklad((s) => s.gest !== null) && jestDuza(u);

  return jestObliczona(wynik) && wynik.stan === 'gotowe' && !(czeka && wynik.obwiednia) ? wynik : null;
}

export function UgieciePreta({ u, id }: { u: Uklad; id: string }) {
  const w = useGotowy(u);
  const wiersz = useMemo(() => (w ? ugieciePreta(u, w, id) : null), [u, w, id]);

  if (!w || !wiersz) return null;

  const stan = stanUgiec(w);

  const objasnienie = `Od prostej między końcami przęsła, a na wsporniku od jego utwierdzenia.${jestZelbetowy(u, pret(u, id)) ? ` ${BEZ_RYS}` : ''}`;

  return (
    <>
      <dl className={css.sily}><div><dt><Pojecie tytul="Ugięcie" tresc={objasnienie}>{wiersz.nazwa}</Pojecie></dt><dd>{wiersz.wartosc}</dd></div></dl>
      {stan ? <p className={css.dopisek}>Ugięcie {Z_KOMBINACJI_UZYTKOWANIA[stan]}.</p> : null}
    </>
  );
}

export function RuchyWezla({ u, id }: { u: Uklad; id: string }) {
  const w = useGotowy(u);
  const wiersze = useMemo(() => (w ? ruchyWezla(u, w, id) : null), [u, w, id]);

  if (!w || !wiersze) return null;

  if (wiersze.length === 0) return <p className={css.dopisek}>Ten węzeł się nie rusza.</p>;

  const stan = stanUgiec(w);

  return (
    <>
      <dl className={css.sily} aria-label="Ruch węzła">
        {wiersze.map((q) => <div key={q.nazwa}><dt>{q.nazwa}</dt><dd>{q.wartosc}</dd></div>)}
      </dl>
      {stan ? <p className={css.dopisek}>Ruch węzła {Z_KOMBINACJI_UZYTKOWANIA[stan]}.</p> : null}
    </>
  );
}

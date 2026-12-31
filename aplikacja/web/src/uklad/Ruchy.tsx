import { useMemo, useState } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { useUklad } from '../stan/uklad.ts';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { jestZelbetowy, pret } from '@strzemie/edycja/uklad';
import { opisUgieciaRygla, ugiecieRygla, wierszeUgieciaRygla, type UgiecieRygla } from '@strzemie/edycja/ugiecie-rygla';
import { PRETY_PRZYKLADOWE } from '@strzemie/edycja/zastrzezenia';
import { jestDuza } from './obwiednia.ts';
import { coPoPorazce, useCzekaNaPoprawki } from './poprawki.ts';
import { ruchyWezla, stanUgiec, ugieciePreta, Z_KOMBINACJI_UZYTKOWANIA } from './ruchy.ts';
import { useWidziany } from './useWidziany.ts';
import { jestObliczona, type Obliczona } from './wynik.ts';
import css from './pasek.module.css';

const BEZ_RYS = 'Liczone sprężyście, bez rys w betonie. W zarysowanym pręcie jest kilka razy większe.';

function useGotowy(u: Uklad): Obliczona | null {
  const { wynik } = useWidziany(u);
  const czeka = useUklad((s) => s.gest !== null) && jestDuza(u);

  return jestObliczona(wynik) && wynik.stan === 'gotowe' && !(czeka && wynik.obwiednia) ? wynik : null;
}

function UgiecieZRysami({ w, liczySie, poPorazce }: { w: UgiecieRygla; liczySie: boolean; poPorazce: string | null }) {
  return (
    <>
      {liczySie ? <p role="status" className={css.dopisek}>Liczy się nowe ugięcie. Niżej jest jeszcze poprzednie.</p> : null}
      {poPorazce ? <p role="status" className={css.dopisek}>Nie udało się policzyć ramy po zarysowaniu. {poPorazce}</p> : null}
      <dl className={css.sily} aria-label="Ugięcie rygla">
        {wierszeUgieciaRygla(w).map((q) => <div key={q.nazwa} data-zle={q.przekroczona || undefined}><dt>{q.nazwa}</dt><dd>{q.wartosc}</dd></div>)}
      </dl>
      <p className={css.dopisek}>{opisUgieciaRygla(w)}{w.zbrojeniePrzykladowe ? ` ${PRETY_PRZYKLADOWE}` : ''}</p>
    </>
  );
}

interface OstatnieUgiecie {
  readonly sesja: number;
  readonly id: string;
  readonly w: UgiecieRygla;
}

interface UgiecieNaEkranie {
  readonly w: UgiecieRygla | null;
  readonly liczySie: boolean;
}

function useUgiecieRygla(u: Uklad, id: string, widac: boolean): UgiecieNaEkranie {
  const sesja = useUklad((s) => s.sesja);
  const potrzebne = widac && daSieOtworzyc(u, pret(u, id));
  const liczySie = useCzekaNaPoprawki(u, potrzebne);
  const [poprzednie, zapamietaj] = useState<OstatnieUgiecie | null>(null);
  const nowe = potrzebne && !liczySie ? ugiecieRygla(u, id) : null;

  if (nowe && poprzednie?.w !== nowe) zapamietaj({ sesja, id, w: nowe });

  return { w: liczySie && poprzednie?.id === id && poprzednie.sesja === sesja ? poprzednie.w : nowe, liczySie };
}

export function UgieciePreta({ u, id }: { u: Uklad; id: string }) {
  const w = useGotowy(u);
  const wiersz = useMemo(() => (w ? ugieciePreta(u, w, id) : null), [u, w, id]);
  const rygla = useUgiecieRygla(u, id, w !== null);

  if (!w) return null;

  if (rygla.w) return <UgiecieZRysami w={rygla.w} liczySie={rygla.liczySie} poPorazce={coPoPorazce(u)} />;

  if (rygla.liczySie) return <p role="status" className={css.dopisek}>Liczy się ugięcie po latach.</p>;

  if (!wiersz) return null;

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
  const bezRys = u.prety.some((p) => (p.od === id || p.do === id) && jestZelbetowy(u, p));

  return (
    <>
      <dl className={css.sily} aria-label="Ruch węzła">
        {wiersze.map((q) => <div key={q.nazwa}><dt>{q.nazwa}</dt><dd>{q.wartosc}</dd></div>)}
      </dl>
      {stan ? <p className={css.dopisek}>Ruch węzła {Z_KOMBINACJI_UZYTKOWANIA[stan]}{bezRys ? ', bez rys w betonie' : ''}.</p> : bezRys ? <p className={css.dopisek}>Ruch węzła bez rys w betonie.</p> : null}
    </>
  );
}

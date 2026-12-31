/** Schemat i wykresy na jednej osi x. Szerokość tej kolumny wyznacza oś. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { OsXKontekst, utworzOsX, type OsX } from '../os-x.ts';
import Schemat from '../schemat/index.tsx';
import { policzUklad, type Uklad } from '../schemat/uklad.ts';
import { useDwaKierunki, useRzut } from '../stan/analiza.ts';
import { NAZWA_RZUTU, rzutBelki } from '@strzemie/edycja/kierunki';
import { useWReku } from '../gest/w-reku.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Segmenty } from '../ui/index.tsx';
import { useWysokieOkno } from '../ui/kursor.tsx';
import Wykresy from '../wykresy/index.tsx';
import { useWidacWplyw } from '../wykresy/wplyw.ts';
import { REM } from '../ui/rem.ts';
import { mierzTerazIPoZmianie } from '../ui/rozmiar.ts';
import css from './uklad.module.css';
import { klucze, wymagane } from '@strzemie/silnik/krotki';

const RZUTY = klucze(NAZWA_RZUTU).map((wartosc) => ({ wartosc, etykieta: NAZWA_RZUTU[wartosc] }));

/** Wiersz przełącznika, tyle samo co w `uklad.module.css`. Zabiera miejsce wykresom, więc nic nie wychodzi poza okno. */
const WYS_PRZELACZNIKA = 3 * REM;

function useUkladPozaRuchem(os: OsX): Uklad {
  const projekt = useProjekt((s) => s.projekt);
  const wReku = useWReku((s) => s.co === 'schemat');
  const rzut = useRzut();
  const wysokie = useWysokieOkno();
  const zaznaczone = useWidok((s) => (s.zaznaczenie?.rodzaj === 'obciazenie' ? s.zaznaczenie.id : null));
  const swiezy = useMemo(() => policzUklad(rzutBelki(projekt, rzut), os, { wysokie, rzut, zaznaczone }), [projekt, rzut, os, wysokie, zaznaczone]);
  const [ostatni, zapamietaj] = useState(swiezy);

  if (!wReku && ostatni !== swiezy) zapamietaj(swiezy);

  return wReku ? ostatni : swiezy;
}

export default function WidokWykresow() {
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const dwaKierunki = useDwaKierunki();
  const rzut = useWidok((s) => s.rzut);
  const kolumna = useRef<HTMLDivElement>(null);
  const [{ szerokosc, wysokosc }, ustaw] = useState({ szerokosc: 1040, wysokosc: 800 });
  /** Linia wpływu nie zależy od obciążeń belki, a siła 1 kN stoi na własnym rysunku podpór, więc schemat ustępuje jej miejsca. */
  const wplyw = useWidacWplyw();
  useLayoutEffect(() => {
    const el = wymagane(kolumna.current, 'kolumna');
    const okno = wymagane(el.parentElement, 'okno wykresów');
    const zmierz = () => ustaw((m) => (m.szerokosc === el.clientWidth && m.wysokosc === okno.clientHeight ? m : { szerokosc: el.clientWidth, wysokosc: okno.clientHeight }));

    return mierzTerazIPoZmianie([el, okno], zmierz);
  }, []);
  const os = useMemo(() => utworzOsX(L, szerokosc), [L, szerokosc]);
  const uklad = useUkladPozaRuchem(os);

  return (
    <div ref={kolumna} className={css.naOsi}>
      {dwaKierunki ? <div className={css.rzut}><Segmenty nazwa="Skąd patrzymy na belkę" wartosc={rzut} opcje={RZUTY} onZmiana={(r) => useWidok.setState({ rzut: r })} /></div> : null}
      <OsXKontekst value={os}>
        {wplyw ? null : <Schemat nieruchome={uklad.nieruchome} />}
        <Wykresy miejsce={wysokosc - (wplyw ? 0 : uklad.wysokosc) - (dwaKierunki ? WYS_PRZELACZNIKA : 0)} />
      </OsXKontekst>
    </div>
  );
}

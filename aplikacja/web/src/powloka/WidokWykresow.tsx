/** Schemat i wykresy na jednej osi x. Szerokość tej kolumny wyznacza oś. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { OsXKontekst, utworzOsX } from '../os-x.ts';
import Schemat from '../schemat/index.tsx';
import { wymiarySchematu } from '../schemat/uklad.ts';
import { useDwaKierunki } from '../stan/analiza.ts';
import { NAZWA_RZUTU, type Rzut } from '@strzemie/edycja/kierunki';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Segmenty } from '../ui/index.tsx';
import { useWysokieOkno } from '../ui/kursor.tsx';
import Wykresy from '../wykresy/index.tsx';
import { useWidacWplyw } from '../wykresy/wplyw.ts';
import { REM } from '../ui/rem.ts';
import css from './uklad.module.css';

const RZUTY = (Object.keys(NAZWA_RZUTU) as Rzut[]).map((wartosc) => ({ wartosc, etykieta: NAZWA_RZUTU[wartosc] }));
/** Wiersz przełącznika, tyle samo co w `uklad.module.css`. Zabiera miejsce wykresom, więc nic nie wychodzi poza okno. */
const WYS_PRZELACZNIKA = 3 * REM;

export default function WidokWykresow() {
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const dwaKierunki = useDwaKierunki();
  const rzut = useWidok((s) => s.rzut);
  const kolumna = useRef<HTMLDivElement>(null);
  const [{ szerokosc, wysokosc }, ustaw] = useState({ szerokosc: 1040, wysokosc: 800 });
  const wysokie = useWysokieOkno();
  /** Linia wpływu nie zależy od obciążeń belki, a siła 1 kN stoi na własnym rysunku podpór, więc schemat ustępuje jej miejsca. */
  const wplyw = useWidacWplyw();
  useLayoutEffect(() => {
    const el = kolumna.current!;
    const okno = el.parentElement!;
    const zmierz = () => ustaw((m) => (m.szerokosc === el.clientWidth && m.wysokosc === okno.clientHeight ? m : { szerokosc: el.clientWidth, wysokosc: okno.clientHeight }));
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    obserwator.observe(okno);
    return () => obserwator.disconnect();
  }, []);
  const os = useMemo(() => utworzOsX(L, szerokosc), [L, szerokosc]);
  return (
    <div ref={kolumna} className={css.naOsi}>
      {dwaKierunki ? <div className={css.rzut}><Segmenty nazwa="Skąd patrzymy na belkę" wartosc={rzut} opcje={RZUTY} onZmiana={(r) => useWidok.setState({ rzut: r })} /></div> : null}
      <OsXKontekst value={os}>
        {wplyw ? null : <Schemat />}
        <Wykresy miejsce={wysokosc - (wplyw ? 0 : wymiarySchematu(szerokosc, wysokie).wysokosc) - (dwaKierunki ? WYS_PRZELACZNIKA : 0)} />
      </OsXKontekst>
    </div>
  );
}

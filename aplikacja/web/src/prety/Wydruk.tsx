/** Podgląd kartek z rysunkiem i wykazem. Rysunek jest w skali, więc można mierzyć go linijką. */
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Maximize2, Minimize2, Printer, X } from 'lucide-react';
import type { Projekt, Wykaz, WynikAnalizy } from '@strzemie/silnik';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { KARTKA, MM, zlozArkusze, type Arkusze, type Czesc, type Format } from './arkusz.ts';
import { PrzekrojPretow, Widok } from './Rysunek.tsx';
import { TabelaNaKartce } from './Tabela.tsx';
import type { Przekroj } from './uklad.ts';
import css from './wydruk.module.css';

type Ok = Extract<WynikAnalizy, { ok: true }>;

interface Props {
  wynik: Ok;
  wykaz: Wykaz;
  przekroje: readonly Przekroj[];
  onZamknij: () => void;
}

const FORMATY = [{ wartosc: 'A4', etykieta: 'A4' }, { wartosc: 'A3', etykieta: 'A3' }] as const;
const formatDaty = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

export default function Wydruk(props: Props) {
  const okno = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) props.onZamknij(); }}>
      <Dialog.Portal>
        <Dialog.Popup ref={okno} initialFocus={okno} className={css.okno}><Zawartosc {...props} /></Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Zawartosc({ wynik, wykaz, przekroje }: Props) {
  const [format, ustawFormat] = useState<Format>('A4');
  const [naturalna, ustawNaturalna] = useState(false);
  const [stol, miejsce] = useMiejsce();
  const arkusze = useMemo(() => zlozArkusze(wynik.model, wykaz, przekroje, format), [wynik, wykaz, przekroje, format]);
  const dopasowana = Math.min(miejsce / (KARTKA[format].szerokosc * MM), 1);
  const zoom = naturalna ? 1 : dopasowana;
  return (
    <>
      <header className={css.pasek}>
        <Dialog.Title className={css.tytul}>Pręty na budowę</Dialog.Title>
        {dopasowana < 1 ? <Przycisk znak={naturalna ? Minimize2 : Maximize2} onClick={() => ustawNaturalna(!naturalna)}>{naturalna ? 'Cała kartka' : 'Skala 1:1'}</Przycisk> : null}
        <div className={css.formaty}><Segmenty nazwa="Kartka" wartosc={format} opcje={FORMATY} onZmiana={ustawFormat} /></div>
        <Przycisk znak={Printer} wariant="glowny" onClick={() => window.print()}>Drukuj</Przycisk>
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij podgląd" />} />
      </header>
      <div ref={stol} className={css.stol} tabIndex={0} role="region" aria-label="Podgląd kartek">
        <div className={css.kartki} data-rysunek="" style={{ zoom }}>
          {arkusze.kartki.map((czesci, i) => (
            <Kartka key={`${format}/${i}`} projekt={wynik.model.projekt} arkusze={arkusze} format={format} nr={i + 1}>
              {czesci.map((c, k) => <CzescKartki key={k} c={c} arkusze={arkusze} wynik={wynik} wykaz={wykaz} przekroje={przekroje} />)}
            </Kartka>
          ))}
        </div>
      </div>
    </>
  );
}

function Kartka({ projekt: { nazwa, materialy: m, zbrojenie }, arkusze: { skalaWidoku, skalaPrzekrojow, kartki }, format, nr, children }: {
  projekt: Projekt; arkusze: Arkusze; format: Format; nr: number; children: ReactNode;
}) {
  const wymiary = { '--szer': `${KARTKA[format].szerokosc}mm`, '--wys': `${KARTKA[format].wysokosc}mm` } as CSSProperties;
  return (
    <article className={css.kartka} data-format={format} style={wymiary}>
      <header><b>{nazwa}</b><span>Beton {m.beton}, pręty {m.stalPodluzna}, strzemiona {m.stalStrzemion}, otulina {zbrojenie.otulina} mm</span></header>
      <div className={css.trescKartki}>{children}</div>
      <footer><span>Belka 1:{skalaWidoku}, przekroje 1:{skalaPrzekrojow}, wymiary w mm</span><span>{formatDaty.format(new Date())}{kartki.length > 1 ? `, kartka ${nr} z ${kartki.length}` : ''}</span></footer>
    </article>
  );
}

function CzescKartki({ c, arkusze: { widok, skalaPrzekrojow }, wynik: { model }, wykaz, przekroje }: {
  c: Czesc; arkusze: Arkusze; wynik: Ok; wykaz: Wykaz; przekroje: readonly Przekroj[];
}) {
  const rysunki = (lista: readonly Przekroj[]) => lista.map((p) => <PrzekrojPretow key={p.nazwa} model={model} wykaz={wykaz} przekroj={p} skala={MM / skalaPrzekrojow} />);
  switch (c.rodzaj) {
    case 'widok': return <Widok model={model} wykaz={wykaz} u={widok} przekroje={przekroje} />;
    case 'przekroje': return <div className={css.rzad}>{rysunki(c.przekroje)}</div>;
    case 'wykaz': return <div className={css.rzad}>{rysunki(c.obok)}<TabelaNaKartce wykaz={wykaz} od={c.od} do={c.do} zSumami={c.zSumami} /></div>;
    default: return c satisfies never;
  }
}

/** Szerokość, w której ma się zmieścić kartka, px. */
function useMiejsce() {
  const ref = useRef<HTMLDivElement>(null);
  const [miejsce, ustaw] = useState(1000);
  useLayoutEffect(() => {
    const el = ref.current!;
    const zmierz = () => {
      const styl = getComputedStyle(el);
      ustaw(el.clientWidth - parseFloat(styl.paddingLeft) - parseFloat(styl.paddingRight));
    };
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  return [ref, miejsce] as const;
}

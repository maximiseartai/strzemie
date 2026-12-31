/** Podgląd kartek z rysunkiem i wykazem. Rysunek jest w skali, więc można mierzyć go linijką. */
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Maximize2, Minimize2, Printer, X } from 'lucide-react';
import { rozrysujPrety, type Projekt, type Rozrysowanie, type SlupyPodpor, type Wykaz, type WynikAnalizy } from '@strzemie/silnik';
import { Zaznacznik } from '../dane/pola.tsx';
import { Przycisk, Segmenty, Wybor } from '../ui/index.tsx';
import { KARTKA, MM, stopka, zlozArkusze, type Arkusze, type Czesc, type Format, type Rysunek } from './arkusz.ts';
import { Kreski } from './Kreski.tsx';
import { Obwiednia } from './Obwiednia.tsx';
import { PrzekrojPretow, Widok } from './Rysunek.tsx';
import { TabelaNaKartce } from './Tabela.tsx';
import type { Przekroj } from './uklad.ts';
import css from './wydruk.module.css';

type Ok = Extract<WynikAnalizy, { ok: true }>;

interface Props {
  wynik: Ok;
  wykaz: Wykaz;
  przekroje: readonly Przekroj[];
  slupy: SlupyPodpor | undefined;
  onZamknij: () => void;
}

const FORMATY = (['A4', 'A3', 'A2', 'A1'] as const).map((f) => ({ wartosc: f, etykieta: f }));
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

function Zawartosc({ wynik, wykaz, przekroje, slupy }: Props) {
  const [format, ustawFormat] = useState<Format>('A4');
  const [skala, ustawSkale] = useState<number | null>(null);
  const [obwiednia, ustawObwiednie] = useState(true);
  const [naturalna, ustawNaturalna] = useState(false);
  const r = useMemo(() => rozrysujPrety(wynik.model, wynik.analiza), [wynik]);
  const [stol, miejsce] = useMiejsce();
  const arkusze = useMemo(() => zlozArkusze(wynik.model, wykaz, przekroje, format, { skala, zObwiednia: obwiednia && r !== null }), [wynik, wykaz, przekroje, format, skala, obwiednia, r]);
  const dopasowana = Math.min(miejsce / (KARTKA[format].szerokosc * MM), 1);
  const zoom = naturalna ? 1 : dopasowana;
  return (
    <>
      <header className={css.pasek}>
        <Dialog.Title className={css.tytul}>Rozrysowanie prętów</Dialog.Title>
        {dopasowana < 1 ? <Przycisk znak={naturalna ? Minimize2 : Maximize2} onClick={() => ustawNaturalna(!naturalna)}>{naturalna ? 'Cała kartka' : 'Prawdziwy rozmiar'}</Przycisk> : null}
        {r ? <Zaznacznik nazwa="Obwiednia" wartosc={arkusze.widok.obwiednia !== null} onZmiana={ustawObwiednie} /> : null}
        <div className={css.skala}><Wybor nazwa="Skala" wartosc={String(arkusze.skalaWidoku)} opcje={arkusze.skale.map((s) => ({ wartosc: String(s), etykieta: `1:${s}` }))} onZmiana={(s) => ustawSkale(Number(s))} /></div>
        <div className={css.formaty}><Segmenty nazwa="Kartka" wartosc={format} opcje={FORMATY} onZmiana={ustawFormat} /></div>
        <Przycisk znak={Printer} wariant="glowny" onClick={() => window.print()}>Drukuj</Przycisk>
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij podgląd" />} />
      </header>
      <div ref={stol} className={css.stol} tabIndex={0} role="region" aria-label="Podgląd kartek">
        <div className={css.kartki} data-rysunek="" style={{ zoom }}>
          {arkusze.kartki.map((czesci, i) => (
            <Kartka key={`${format}/${i}`} projekt={wynik.model.projekt} arkusze={arkusze} format={format} nr={i + 1}>
              {czesci.map((c, k) => <CzescKartki key={k} c={c} arkusze={arkusze} wynik={wynik} r={r} wykaz={wykaz} przekroje={przekroje} slupy={slupy} />)}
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
  const wymiary = { '--szer': `${KARTKA[format].szerokosc}mm`, '--wys': `${KARTKA[format].wysokosc}mm`, '--stopka': `${stopka(format)}mm` } as CSSProperties;
  const skale = `Belka 1:${skalaWidoku}, przekroje 1:${skalaPrzekrojow}`;
  const data = formatDaty.format(new Date());
  return (
    <article className={css.kartka} data-format={format} style={wymiary}>
      <header><b>{nazwa}</b><span>Beton {m.beton}, pręty {m.stalPodluzna}, strzemiona {m.stalStrzemion}, otulina {zbrojenie.otulina} mm</span></header>
      <div className={css.trescKartki}>{children}</div>
      <footer>
        {format === 'A4' ? <><span>{skale}, wymiary w mm</span><span>{data}{kartki.length > 1 ? `, kartka ${nr} z ${kartki.length}` : ''}</span></> : (
          <>
            <span>Wymiary w mm</span>
            <table className={css.tabelka}>
              <tbody>
                <tr><th scope="row">Rysunek</th><td colSpan={3}><b>{nazwa}</b>, zbrojenie</td></tr>
                <tr><th scope="row">Skala</th><td>{skale}</td><th scope="row">Data</th><td>{data}</td></tr>
                <tr><th scope="row">Wykonał</th><td /><th scope="row">Kartka</th><td>{nr} z {kartki.length}</td></tr>
                <tr><th scope="row">Sprawdził</th><td /><th scope="row">Ocena</th><td /></tr>
              </tbody>
            </table>
          </>
        )}
      </footer>
    </article>
  );
}

function CzescKartki({ c, arkusze: { widok, skalaPrzekrojow }, wynik: { model, analiza }, r, wykaz, przekroje, slupy }: {
  c: Czesc; arkusze: Arkusze; wynik: Ok; r: Rozrysowanie | null; wykaz: Wykaz; przekroje: readonly Przekroj[]; slupy: SlupyPodpor | undefined;
}) {
  const rysunki = (lista: readonly Rysunek[]) => lista.map((q) => (q.rodzaj === 'przekroj'
    ? <PrzekrojPretow key={q.przekroj.nazwa} model={model} wykaz={wykaz} przekroj={q.przekroj} skala={MM / skalaPrzekrojow} />
    : <Kreski key={q.pozycja.nr} elementy={q.elementy} skala={MM / skalaPrzekrojow} opis={`Kształt pozycji ${q.pozycja.nr}`} />));

  switch (c.rodzaj) {
    case 'widok': return (
      <Widok model={model} wykaz={wykaz} u={widok} przekroje={przekroje} slupy={slupy}>
        {r && widok.obwiednia ? <Obwiednia analiza={analiza} r={r} x={widok.x} szerokosc={widok.szerokosc} pas={widok.obwiednia} wskazana={null} ciagniety={null} /> : null}
      </Widok>
    );
    case 'przekroje': return <div className={css.rzad}>{rysunki(c.rzad)}</div>;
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

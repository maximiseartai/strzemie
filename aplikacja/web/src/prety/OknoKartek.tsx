import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Maximize2, Minimize2, Printer, X } from 'lucide-react';
import { formatDaty } from '../notka/skala.ts';
import { Przycisk } from '../ui/index.tsx';
import { KARTKA, MM, stopka, type Format } from './arkusz.ts';
import css from './wydruk.module.css';

export const FORMATY = (['A4', 'A3', 'A2', 'A1'] as const).map((f) => ({ wartosc: f, etykieta: f }));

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

export function OknoKartek({ onZamknij, children }: { onZamknij: () => void; children: ReactNode }) {
  const okno = useRef<HTMLDivElement>(null);

  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onZamknij(); }}>
      <Dialog.Portal>
        <Dialog.Popup ref={okno} initialFocus={okno} className={css.okno}>{children}</Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function PodgladKartek({ tytul, format, narzedzia, children }: { tytul: string; format: Format; narzedzia: ReactNode; children: ReactNode }) {
  const [naturalna, ustawNaturalna] = useState(false);
  const [stol, miejsce] = useMiejsce();
  const dopasowana = Math.min(miejsce / (KARTKA[format].szerokosc * MM), 1);

  return (
    <>
      <header className={css.pasek}>
        <Dialog.Title className={css.tytul}>{tytul}</Dialog.Title>
        {dopasowana < 1 ? <Przycisk znak={naturalna ? Minimize2 : Maximize2} onClick={() => ustawNaturalna(!naturalna)}>{naturalna ? 'Cała kartka' : 'Prawdziwy rozmiar'}</Przycisk> : null}
        {narzedzia}
        <Przycisk znak={Printer} wariant="glowny" onClick={() => window.print()}>Drukuj</Przycisk>
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij podgląd" />} />
      </header>
      <div ref={stol} className={css.stol} tabIndex={0} role="region" aria-label="Podgląd kartek">
        <div className={css.kartki} data-rysunek="" style={{ zoom: naturalna ? 1 : dopasowana }}>{children}</div>
      </div>
    </>
  );
}

interface PropsKartki {
  nazwa: string;
  opis: string;
  skale: string;
  format: Format;
  nr: number;
  ile: number;
  children: ReactNode;
}

export function Kartka({ nazwa, opis, skale, format, nr, ile, children }: PropsKartki) {
  const wymiary = { '--szer': `${KARTKA[format].szerokosc}mm`, '--wys': `${KARTKA[format].wysokosc}mm`, '--stopka': `${stopka(format)}mm` } as CSSProperties;
  const data = formatDaty.format(new Date());

  return (
    <article className={css.kartka} data-format={format} style={wymiary}>
      <header><b>{nazwa}</b><span>{opis}</span></header>
      <div className={css.trescKartki}>{children}</div>
      <footer>
        {format === 'A4' ? <><span>{skale.startsWith('1:') ? `Skala ${skale}` : skale}, wymiary w mm</span><span>{data}{ile > 1 ? `, kartka ${nr} z ${ile}` : ''}</span></> : (
          <>
            <span>Wymiary w mm</span>
            <table className={css.tabelka}>
              <tbody>
                <tr><th scope="row">Rysunek</th><td colSpan={3}><b>{nazwa}</b>, zbrojenie</td></tr>
                <tr><th scope="row">Skala</th><td>{skale}</td><th scope="row">Data</th><td>{data}</td></tr>
                <tr><th scope="row">Wykonał</th><td /><th scope="row">Kartka</th><td>{nr} z {ile}</td></tr>
                <tr><th scope="row">Sprawdził</th><td /><th scope="row">Ocena</th><td /></tr>
              </tbody>
            </table>
          </>
        )}
      </footer>
    </article>
  );
}

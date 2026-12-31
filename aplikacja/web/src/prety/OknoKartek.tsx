import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { useKrojeWczytane } from '../druk/gotowosc.ts';
import { PodgladDruku, PrzyciskDruku } from '../druk/Podglad.tsx';
import { Rysunki } from '../druk/Rysunki.tsx';
import { formatDaty } from '../notka/skala.ts';
import { Przycisk } from '../ui/index.tsx';
import { useRozmiarTresci } from '../ui/rozmiar.ts';
import { KARTKA, MM, stopka, type Format } from './arkusz.ts';
import css from './wydruk.module.css';

export const FORMATY = (['A4', 'A3', 'A2', 'A1'] as const).map((f) => ({ wartosc: f, etykieta: f }));

const PRZED_POMIAREM = { szer: 1000, wys: 0 };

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

export function PodgladKartek({ tytul, nazwa, format, narzedzia, children }: { tytul: string; nazwa: string; format: Format; narzedzia: ReactNode; children: ReactNode }) {
  const [naturalna, ustawNaturalna] = useState(false);
  const [stol, { szer: miejsce }, kartki] = useRozmiarTresci(PRZED_POMIAREM);
  const dopasowana = Math.min(miejsce / (KARTKA[format].szerokosc * MM), 1);

  return (
    <>
      <header className={css.pasek}>
        <Dialog.Title className={css.tytul}>{tytul}</Dialog.Title>
        {dopasowana < 1 ? <Przycisk znak={naturalna ? Minimize2 : Maximize2} onClick={() => ustawNaturalna(!naturalna)}>{naturalna ? 'Cała kartka' : 'Prawdziwy rozmiar'}</Przycisk> : null}
        {narzedzia}
        <Rysunki zrodlo={() => kartki.current} nazwa={nazwa} />
        <PrzyciskDruku />
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij podgląd" />} />
      </header>
      <PodgladDruku ref={stol} nazwa="Podgląd kartek" kartka={KARTKA[format]} skala={naturalna ? 1 : dopasowana} gotowy={useKrojeWczytane()} klasaStolu={css.stol} klasaKartek={css.kartki}>{children}</PodgladDruku>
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
  const wymiary = { '--stopka': `${stopka(format)}mm` } as CSSProperties;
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

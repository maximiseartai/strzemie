import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { useKrojeWczytane } from '../druk/gotowosc.ts';
import { PodgladDruku, PrzyciskDruku } from '../druk/Podglad.tsx';
import { PolaTytulowej } from '../druk/PolaTytulowej.tsx';
import { Rysunki } from '../druk/Rysunki.tsx';
import { useTytulowa } from '../druk/tytulowa.ts';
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

interface PropsPodgladu {
  readonly tytul: string;
  readonly nazwa: string;
  readonly format: Format;
  readonly narzedzia: ReactNode;
  readonly kartki: readonly TrescKartki[];
}

export function PodgladKartek({ tytul, nazwa, format, narzedzia, kartki }: PropsPodgladu) {
  const [naturalna, ustawNaturalna] = useState(false);
  const [stol, { szer: miejsce }, naStole] = useRozmiarTresci(PRZED_POMIAREM);
  const { dane, data } = useTytulowa(nazwa, formatDaty.format(new Date()));
  const wersja = useMemo(() => ({ kartki, dane, data }), [kartki, dane, data]);
  const dopasowana = Math.min(miejsce / (KARTKA[format].szerokosc * MM), 1);

  return (
    <>
      <header className={css.pasek}>
        <Dialog.Title className={css.tytul}>{tytul}</Dialog.Title>
        {dopasowana < 1 ? <Przycisk znak={naturalna ? Minimize2 : Maximize2} onClick={() => ustawNaturalna(!naturalna)}>{naturalna ? 'Cała kartka' : 'Prawdziwy rozmiar'}</Przycisk> : null}
        {narzedzia}
        <PolaTytulowej nazwa="Podpis w tabliczce" projekt={nazwa} dane={dane} data={data} />
        <Rysunki zrodlo={() => naStole.current} nazwa={nazwa} />
        <PrzyciskDruku nazwa={`${nazwa}, ${tytul.charAt(0).toLowerCase()}${tytul.slice(1)}`} />
        <Dialog.Close render={<Przycisk znak={X} aria-label="Zamknij podgląd" />} />
      </header>
      <PodgladDruku ref={stol} nazwa="Podgląd kartek" kartka={KARTKA[format]} skala={naturalna ? 1 : dopasowana} wersja={wersja} gotowy={useKrojeWczytane()} klasaStolu={css.stol} klasaKartek={css.kartki}><Kartki kartki={kartki} format={format} /></PodgladDruku>
    </>
  );
}

export interface TrescKartki {
  readonly nazwa: string;
  readonly opis: string;
  readonly skale: string;
  readonly tresc: ReactNode;
  readonly obiekt?: string;
  readonly bezDopisku?: boolean;
}

interface PropsKartki {
  readonly kartka: TrescKartki;
  readonly format: Format;
  readonly nr: number;
  readonly ile: number;
}

const Podpis = ({ children }: { children: string }) => <td className={css.podpis}>{children}</td>;

function Tabliczka({ kartka: { nazwa, skale, obiekt, bezDopisku }, format, nr, ile }: PropsKartki) {
  const { dane: { autor, prowadzacy }, data } = useTytulowa(obiekt ?? nazwa, formatDaty.format(new Date()));
  const rysunek = <><b>{nazwa}</b>{bezDopisku ? null : ', zbrojenie'}</>;
  const numer = `${nr} z ${ile}`;

  if (format === 'A4') {
    return (
      <table className={css.tabelkaWWierszu} aria-label="Tabliczka rysunkowa">
        <tbody><tr><th scope="row">Rysunek</th><td className={css.reszta}>{rysunek}</td><th scope="row">Skala</th><td>{skale}</td><th scope="row">Data</th><td>{data}</td><th scope="row">Wykonał</th><Podpis>{autor}</Podpis><th scope="row">Sprawdził</th><Podpis>{prowadzacy}</Podpis><th scope="row">Kartka</th><td>{numer}</td></tr></tbody>
      </table>
    );
  }

  return (
    <table className={css.tabelka} aria-label="Tabliczka rysunkowa">
      <tbody>
        <tr><th scope="row">Rysunek</th><td colSpan={obiekt ? 1 : 3}>{rysunek}</td>{obiekt ? <><th scope="row">Obiekt</th><td>{obiekt}</td></> : null}</tr>
        <tr><th scope="row">Skala</th><td>{skale}</td><th scope="row">Data</th><td>{data}</td></tr>
        <tr><th scope="row">Wykonał</th><td>{autor}</td><th scope="row">Kartka</th><td>{numer}</td></tr>
        <tr><th scope="row">Sprawdził</th><td>{prowadzacy}</td><th scope="row">Ocena</th><td /></tr>
      </tbody>
    </table>
  );
}

function Kartka({ kartka, format, nr, ile }: PropsKartki) {
  const { nazwa, opis, tresc, obiekt } = kartka;
  const wymiary = { '--stopka': `${stopka(format)}mm` };

  return (
    <article className={css.kartka} data-format={format} style={wymiary} aria-label={`Kartka ${nr} z ${ile}`}>
      <header><b>{obiekt ? `${obiekt}, ` : ''}{nazwa}</b><span>{opis}. Wymiary w mm</span></header>
      <div className={css.trescKartki}>{tresc}</div>
      <footer>{format === 'A4' ? null : <span />}<Tabliczka kartka={kartka} format={format} nr={nr} ile={ile} /></footer>
    </article>
  );
}

export const Kartki = ({ kartki, format }: { kartki: readonly TrescKartki[]; format: Format }) => kartki.map((k, i) => <Kartka key={`${format}/${i}`} kartka={k} format={format} nr={i + 1} ile={kartki.length} />);

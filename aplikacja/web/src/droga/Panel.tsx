import { useEffect } from 'react';
import { ArrowLeft, ChevronRight, PencilLine } from 'lucide-react';
import { pokazPole } from '../dane/cel.ts';
import { grupaPola, zaznaczeniePola } from '../dane/uwagi.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { zapiszWynik } from '../obliczenia/zapis.ts';
import { przypnijX, useWidok, zaznacz } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { useCzytanaDroga, type CzytanaDroga } from './czytaj.ts';
import { wrocWDrodze, zamknijDroge, zejdzNizej } from './stan.ts';
import { celWiersza, type Dokumenty, type WierszDrogi } from './wiersze.ts';
import css from './droga.module.css';

export default function PanelDrogi() {
  const droga = useCzytanaDroga();
  const przekroj_m = droga?.przekroj_m ?? null;
  const jest = droga !== null;
  const obokKrokow = useWidok((s) => s.widok === 'obliczenia');

  useEffect(() => {
    if (!jest) zamknijDroge();
    else if (przekroj_m !== null) przypnijX(przekroj_m);
  }, [jest, przekroj_m]);

  return droga ? <TrescDrogi droga={droga} zOpisem={!obokKrokow} /> : null;
}

function Powrot({ szlak, poczatek }: Pick<CzytanaDroga, 'szlak' | 'poczatek'>) {
  if (szlak.length === 0) return <>Wróć do danych</>;
  const poprzednia = szlak.at(-2);
  const symbol = poprzednia ? poprzednia.symbol : poczatek;

  return <>Wróć: {symbol ? <Wzor tex={symbol} /> : <Tekst>{poprzednia?.nazwa ?? ''}</Tekst>}</>;
}

export function TrescDrogi({ droga, zOpisem }: { droga: CzytanaDroga; zOpisem: boolean }) {
  const { symbol, opis, liczba, szlak, poczatek, wiersze, dokumenty } = droga;
  const ostatnia = szlak.at(-1);

  return (
    <section className={css.panel} aria-label="Skąd ta liczba">
      <Przycisk znak={ArrowLeft} onClick={wrocWDrodze}><Powrot szlak={szlak} poczatek={poczatek} /></Przycisk>
      <h2 className={css.liczba} aria-live="polite">
        <span>{symbol ? <Wzor tex={symbol} /> : <Tekst>{ostatnia?.nazwa ?? ''}</Tekst>}</span>
        <strong>{ostatnia?.wartosc ?? zapiszWynik(liczba.wartosc, liczba.jednostka)}</strong>
      </h2>
      {opis && zOpisem ? <p className={css.opis}><Tekst>{opis}</Tekst></p> : null}
      {wiersze.length === 0 ? <p className={css.opis}>Program nie zna jeszcze źródeł tej liczby.</p> : (
        <ul className={css.lista} aria-label="Z czego jest ta liczba">
          {wiersze.map((w, nr) => <li key={w.klucz}><Wiersz w={w} nr={nr} dokumenty={dokumenty} /></li>)}
        </ul>
      )}
    </section>
  );
}

function pokazDane({ projekt, otworzWRamie }: Dokumenty, pole: string): void {
  const element = projekt && zaznaczeniePola(projekt, pole);
  const grupa = projekt && grupaPola(pole);
  zamknijDroge();
  otworzWRamie?.(pole)?.();

  if (grupa) pokazPole({ grupa, element, pole: element ? null : pole });
}

const przestanWskazywac = (): void => zaznacz(null);

function Wiersz({ w, nr, dokumenty }: { w: WierszDrogi; nr: number; dokumenty: Dokumenty }) {
  const { pole } = w;
  const tresc = <><span className={css.nazwa}>{w.symbol ? <Wzor tex={w.symbol} /> : <Tekst>{w.nazwa}</Tekst>}</span><span className={css.wartosc}>{w.wartosc}</span></>;

  if (!w.dalej && pole === null) return <div className={css.wiersz}>{tresc}<span className={css.znak} /></div>;
  const Znak = w.dalej ? ChevronRight : PencilLine;
  const wskaz = (): void => zaznacz(celWiersza(dokumenty, w));

  return (
    <button
      type="button" className={css.wiersz} data-najwieksza={w.najwieksza || undefined}
      onClick={() => { if (w.dalej) zejdzNizej(nr); else if (pole !== null) pokazDane(dokumenty, pole); }}
      onPointerEnter={wskaz} onPointerLeave={przestanWskazywac} onFocus={wskaz} onBlur={przestanWskazywac}
    >
      {tresc}<Znak size={16} className={css.znak} aria-hidden />{w.dalej ? null : <span className="tylko-czytnik">, zmień</span>}
    </button>
  );
}

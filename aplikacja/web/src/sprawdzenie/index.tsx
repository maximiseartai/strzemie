/** Dowód, że program liczy dobrze: jedno zdanie i wykres, a po kliknięciu skąd to wiemy i gdzie się mylimy. */
import { useMemo, useState } from 'react';
import { odmiana } from '../dane/opisy.ts';
import { zapis } from '../format.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { DANE } from './dane.ts';
import { Laboratoria } from './Laboratoria.tsx';
import { Podobne } from './Podobne.tsx';
import { podobneBelki } from './podobne.ts';
import { data } from './zapis.ts';
import { ZnaneBledy } from './ZnaneBledy.tsx';
import { ZrodloDowodu } from './Zrodlo.tsx';
import css from './sprawdzenie.module.css';

const { glowne, ksiazki, programy, laboratoria, pomylki, znaneBledy, projekty } = DANE;

const lata = laboratoria.belki.flatMap((b) => b.rok ?? []);
const ile = (n: number, jeden: string, kilka: string, wiele: string) => `${zapis(n, 0)} ${odmiana(n, jeden, kilka, wiele)}`;

type Czesc = 'laboratoria' | 'programy' | 'ksiazki' | 'podobne' | 'bledy';

export default function Sprawdzenie() {
  const [czesc, wybierz] = useState<Czesc>('laboratoria');
  const wynik = useAnaliza();
  const podobne = useMemo(() => (wynik.ok ? podobneBelki(wynik.model, wynik.analiza, laboratoria.belki) : null), [wynik]);
  const czesci: readonly [Czesc, string, string][] = [
    ['laboratoria', 'Laboratoria', `${Math.min(...lata)} do ${Math.max(...lata)}`],
    ['programy', 'Inne programy', ile(programy.liczba, 'belka', 'belki', 'belek')],
    ['ksiazki', 'Książki', ile(ksiazki.liczba, 'przykład', 'przykłady', 'przykładów')],
    ['podobne', 'Podobne do twojej', podobne?.stan === 'sa' ? ile(podobne.podobne.length, 'belka', 'belki', 'belek') : 'brak'],
    ['bledy', 'Znane błędy', ile(znaneBledy.filter((b) => b.naprawiony === null).length, 'otwarty', 'otwarte', 'otwartych')],
  ];
  return (
    <div className={css.strona}>
      <div className={css.kolumna}>
        <h1 className={css.zdanie}>
          {`Zniszczono ${zapis(laboratoria.belki.length, 0)} belek. W\u00a0${glowne.naDziesiec}\u00a0na\u00a010 program przewidział siłę z błędem do ${zapis(glowne.blad * 100, 0)}%.`}
        </h1>
        <nav className={css.czesci} aria-label="Dowody">
          {czesci.map(([id, nazwa, wartosc]) => (
            <button key={id} type="button" aria-current={id === czesc || undefined} onClick={() => wybierz(id)}><span>{nazwa}</span><span>{wartosc}</span></button>
          ))}
        </nav>
        <div className={css.powrot}><Przycisk onClick={() => useWidok.setState({ strona: 'belka' })}>Wróć do belki</Przycisk></div>
      </div>
      <section key={czesc} className={css.dowod} aria-label={czesci.find(([id]) => id === czesc)![1]}>
        {czesc === 'laboratoria' ? <Laboratoria dane={laboratoria} blad={glowne.blad} /> : null}
        {czesc === 'programy' ? <ZrodloDowodu dane={programy} projekty={projekty} pominiete="Pominięte miejsca" /> : null}
        {czesc === 'ksiazki' ? <ZrodloDowodu dane={ksiazki} projekty={projekty} pominiete="Pominięte wielkości" /> : null}
        {czesc === 'podobne' ? <Podobne wynik={podobne} dane={laboratoria} /> : null}
        {czesc === 'bledy' ? <ZnaneBledy pomylki={pomylki} bledy={znaneBledy} /> : null}
        {czesc === 'programy' || czesc === 'ksiazki' ? <p className={css.drobne}>Policzono {data(DANE.data)} silnikiem {DANE.silnik}.</p> : null}
      </section>
    </div>
  );
}

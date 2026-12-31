import { lazy, Suspense } from 'react';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useUklad } from '../powloka/uklad.ts';
import { doProby } from '../stan/uklad.ts';
import { useProjekt } from '../stan/projekt.ts';
import { usePraca } from '../uniesie/usePraca.ts';
import { Lista } from './Lista.tsx';
import { Pytanie } from './Pytanie.tsx';
import { czekaNaOdpowiedz, czynnaPomylka, usePomylka, wspolnyPowod } from './stan.ts';
import { Sterowanie } from './Sterowanie.tsx';
import { useWspolnyPokaz } from './useWspolnyPokaz.ts';
import { Wynik } from './Wynik.tsx';
import css from './pomylka.module.css';

const Belki = lazy(() => import('./Belki.tsx'));

export default function Pomylka() {
  const projekt = doProby(useProjekt((s) => s.projekt));
  const wybrana = usePomylka((s) => s.wybrana);
  const gotowe = usePraca('pomylki', projekt);
  const lista = gotowe?.zadanie === projekt ? (gotowe.wynik ?? []) : [];
  const czynna = czynnaPomylka(lista, wybrana);
  const powod = wspolnyPowod(lista);
  const stan = useWspolnyPokaz(projekt, czynna);
  const pytanie = usePomylka((s) => czekaNaOdpowiedz(s, czynna));
  const zadanoPytanie = usePomylka((s) => s.bezPytan || s.odpowiedzi.size > 0);
  const telefon = useUklad() === 'telefon';
  const pokaz = stan.co === 'gotowy' ? stan.pokaz : null;
  const wynik = czynna && stan.co !== 'liczy' ? <Wynik key={czynna.id} pokaz={pokaz} czynna={czynna} /> : null;

  return (
    <ZPaskami
      strona srodek="bryla"
      kolumna={
        <>
          <h1 className={css.pytanie}>Co, jeśli na budowie ktoś się pomyli?</h1>
          {czynna ? <Lista lista={lista} czynna={czynna} /> : powod ? <p className={css.odmowa}>{powod}</p> : <p className="tylko-czytnik" role="status">Liczę pomyłki</p>}
          {telefon ? null : wynik}
        </>
      }
    >
      <Suspense fallback={null}>
        <Belki projekt={projekt} czynna={czynna} pokaz={pokaz}>
          {pokaz && czynna && pytanie ? <Pytanie key={czynna.id} pokaz={pokaz} czynna={czynna} /> : pokaz ? <Sterowanie pokaz={pokaz} poPytaniu={zadanoPytanie} /> : stan.co === 'bezRuchu' ? <p>{stan.powod}</p> : null}
          {telefon ? wynik : null}
        </Belki>
      </Suspense>
    </ZPaskami>
  );
}

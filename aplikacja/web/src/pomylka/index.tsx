import { lazy, Suspense } from 'react';
import { ZPaskami } from '../powloka/Paski.tsx';
import { doProby } from '../stan/uklad.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useZapytanie } from '../ui/kursor.tsx';
import { usePraca } from '../uniesie/usePraca.ts';
import { poPorazce } from '../stan/porazka.ts';
import { Lista } from './Lista.tsx';
import { Pytanie } from './Pytanie.tsx';
import { czekaNaOdpowiedz, czynnaPomylka, usePomylka, wspolnyPowod } from './stan.ts';
import { Sterowanie } from './Sterowanie.tsx';
import { useWspolnyPokaz, useZPokazu } from './useWspolnyPokaz.ts';
import { Wynik } from './Wynik.tsx';
import css from './pomylka.module.css';

const Belki = lazy(() => import('./Belki.tsx'));

export default function Pomylka() {
  const projekt = doProby(useProjekt((s) => s.projekt));
  const wybrana = usePomylka((s) => s.wybrana);
  const gotowe = usePraca('pomylki', projekt);
  const lista = gotowe?.zadanie === projekt ? (gotowe.wynik ?? []) : [];
  const czynna = czynnaPomylka(lista, wybrana);
  const powod = gotowe?.zadanie === projekt && gotowe.nieudane ? `Nie udało się policzyć pomyłek. ${poPorazce(gotowe.nieudane, 'Każda zmiana belki liczy je od nowa.')}` : wspolnyPowod(lista);
  const stan = useWspolnyPokaz(projekt, czynna);
  const pytanie = usePomylka((s) => czekaNaOdpowiedz(s, czynna));
  const zadanoPytanie = usePomylka((s) => s.bezPytan || s.odpowiedzi.size > 0);
  const nisko = useZapytanie('(max-height: 47.99em)');
  const pokaz = stan.co === 'gotowy' ? stan.pokaz : null;
  const ruszyl = useZPokazu(pokaz, (p) => p.stan !== 'poczatek', false);
  const wynik = czynna && stan.co !== 'liczy' ? <Wynik key={czynna.id} pokaz={pokaz} czynna={czynna} /> : null;

  return (
    <ZPaskami
      strona srodek="bryla"
      kolumna={
        <>
          <h1 className={css.pytanie}>Co, jeśli na budowie ktoś się pomyli?</h1>
          {czynna ? <Lista lista={lista} czynna={czynna} zwinieta={nisko && ruszyl} /> : powod ? <p className={css.odmowa}>{powod}</p> : <p className="tylko-czytnik" role="status">Liczę pomyłki</p>}
          {wynik}
        </>
      }
    >
      <Suspense fallback={null}>
        <Belki projekt={projekt} czynna={czynna} pokaz={pokaz}>
          {pokaz && czynna && pytanie ? <Pytanie key={czynna.id} pokaz={pokaz} czynna={czynna} /> : pokaz ? <Sterowanie pokaz={pokaz} poPytaniu={zadanoPytanie} /> : stan.co === 'bezRuchu' ? <p>{stan.powod}</p> : null}
        </Belki>
      </Suspense>
    </ZPaskami>
  );
}

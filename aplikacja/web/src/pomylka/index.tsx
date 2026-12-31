import { lazy, Suspense } from 'react';
import { ZPaskami } from '../powloka/Paski.tsx';
import { doProby } from '../stan/uklad.ts';
import { useProjekt } from '../stan/projekt.ts';
import { usePraca } from '../uniesie/usePraca.ts';
import { Lista } from './Lista.tsx';
import { czynnaPomylka, usePomylka, wspolnyPowod } from './stan.ts';
import css from './pomylka.module.css';

const Belki = lazy(() => import('./Belki.tsx'));

export default function Pomylka() {
  const projekt = doProby(useProjekt((s) => s.projekt));
  const wybrana = usePomylka((s) => s.wybrana);
  const gotowe = usePraca('pomylki', projekt);
  const lista = gotowe?.zadanie === projekt ? (gotowe.wynik ?? []) : [];
  const czynna = czynnaPomylka(lista, wybrana);
  const powod = wspolnyPowod(lista);

  return (
    <ZPaskami
      strona srodek="bryla"
      kolumna={
        <>
          <h1 className={css.pytanie}>Co, jeśli na budowie ktoś się pomyli?</h1>
          {czynna ? <Lista lista={lista} czynna={czynna} /> : powod ? <p className={css.odmowa}>{powod}</p> : <p className="tylko-czytnik" role="status">Liczę pomyłki</p>}
        </>
      }
    >
      <Suspense fallback={null}><Belki projekt={projekt} czynna={czynna} /></Suspense>
    </ZPaskami>
  );
}

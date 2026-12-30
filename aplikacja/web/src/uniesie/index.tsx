/** Ile jeszcze uniesie belka: jedno pytanie, jedna liczba i miejsce, które ją ogranicza. */
import { lazy, Suspense, useMemo } from 'react';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useProjekt } from '../stan/projekt.ts';
import Odpowiedz from './Odpowiedz.tsx';
import Pytanie from './Pytanie.tsx';
import { zlozPytanie } from './pytanie.ts';
import { useUniesie } from './stan.ts';
import css from './uniesie.module.css';
import { usePraca } from './usePraca.ts';

const Belka = lazy(() => import('./Belka.tsx'));

export default function Uniesie() {
  const projekt = useProjekt((s) => s.projekt);
  const stan = useUniesie();
  const zadanie = useMemo(() => {
    const pytanie = zlozPytanie(stan, projekt);
    return pytanie && { projekt, pytanie, niewiadome: stan.stoi ? stan.niewiadome : [], zUgieciem: stan.zUgieciem };
  }, [projekt, stan]);
  const gotowe = usePraca('uniesie', zadanie);
  return (
    <ZPaskami strona srodek="bryla" kolumna={<><Odpowiedz projekt={projekt} zadanie={zadanie} gotowe={gotowe} /><Pytanie projekt={projekt} /></>}>
      <div className={css.scena}>
        <Suspense fallback={null}><Belka projekt={projekt} pytanie={zadanie?.pytanie ?? null} odpowiedz={zadanie && (gotowe?.wynik?.glowna ?? null)} /></Suspense>
      </div>
    </ZPaskami>
  );
}

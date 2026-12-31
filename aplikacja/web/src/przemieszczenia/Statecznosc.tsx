import { useMemo } from 'react';
import { Link2, Pause, Play } from 'lucide-react';
import { statecznosc } from '@strzemie/metody';
import { useKolysanie } from '../stan/kolysanie.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Arkusz, type PropsMetody } from './Arkusz.tsx';
import { KrokiStatecznosci } from './KrokiStatecznosci.tsx';
import { W4 } from './liczby.ts';
import { KrzywaWychylenia, RysunekStatecznosci } from './RysunekStatecznosci.tsx';
import { otworzZadanie, usePrzemieszczenia, useSymbole } from './stan.ts';
import css from './przemieszczenia.module.css';

export function Statecznosc({ podstawa, gora, najwyzej }: PropsMetody) {
  const wynik = useMemo(() => statecznosc(podstawa.uklad), [podstawa.uklad]);
  const udzial = usePrzemieszczenia((s) => s.udzialKrytycznej);
  const { sztywnosc } = useSymbole();
  const gra = useKolysanie((s) => s.gra);

  if (!wynik.ok) {
    const odmowa = (
      <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
        <h1 className={css.zdanie}>Tego się tu nie policzy</h1>
        <p>{wynik.powod}</p>
        <Przyciski><Przycisk znak={Link2} wariant="glowny" onClick={() => otworzZadanie('ramaSciskana')}>Pokaż na ramie z siłami na słupach</Przycisk></Przyciski>
      </div>
    );

    return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} odpowiedz={odmowa} />;
  }

  const s = wynik.statecznosc;

  const odpowiedz = (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>P<sub>kr</sub> = <span className={css.liczba}>{W4(s.lambda2Krytyczne)} {sztywnosc}</span></h1>
      <p>To {W4(s.mnoznikKrytyczny)} razy tyle, co siły na rysunku. Liczba przy każdej sile mówi, ile razy bierze się P.</p>
      <Przyciski><Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj' : 'Porusz'}</Przycisk></Przyciski>
    </div>
  );

  return (
    <Arkusz podstawa={podstawa} uwagi={s.uwagi} gora={gora} odpowiedz={odpowiedz}>
      <RysunekStatecznosci podstawa={podstawa} s={s} udzial={udzial} najwyzej={najwyzej} />
      <KrzywaWychylenia s={s} udzial={udzial} />
      <KrokiStatecznosci s={s} />
    </Arkusz>
  );
}

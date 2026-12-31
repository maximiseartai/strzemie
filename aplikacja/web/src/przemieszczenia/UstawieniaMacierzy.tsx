import { useShallow } from 'zustand/react/shallow';
import { Segmenty } from '../ui/index.tsx';
import { ustaw, usePrzemieszczenia, type LiczbyMacierzy } from './stan.ts';
import css from './przemieszczenia.module.css';

export function UstawieniaMacierzy({ litery, maPrzegub }: { litery: string; maPrzegub: boolean }) {
  const { liczby, redukcja } = usePrzemieszczenia(useShallow((s) => ({ liczby: s.liczbyMacierzy, redukcja: s.redukcjaStatyczna })));

  return (
    <section className={css.zapisMacierzy} aria-label="Zapis macierzy">
      <h2>Zapis macierzy</h2>
      <Segmenty<LiczbyMacierzy>
        nazwa="Liczby w macierzy"
        wartosc={liczby}
        opcje={[{ wartosc: 'przezSztywnosc', etykieta: `Przez ${litery}` }, { wartosc: 'wprost', etykieta: 'W kN i m' }]}
        onZmiana={(liczbyMacierzy) => ustaw({ liczbyMacierzy })}
      />
      {maPrzegub ? (
        <Segmenty<'redukcja' | 'niewiadoma'>
          nazwa="Obrót w przegubie"
          wartosc={redukcja ? 'redukcja' : 'niewiadoma'}
          opcje={[{ wartosc: 'redukcja', etykieta: 'Bez obrotu w przegubie' }, { wartosc: 'niewiadoma', etykieta: 'Z obrotem' }]}
          onZmiana={(v) => ustaw({ redukcjaStatyczna: v === 'redukcja', pole: null })}
        />
      ) : null}
    </section>
  );
}

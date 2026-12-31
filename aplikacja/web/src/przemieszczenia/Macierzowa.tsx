/** Metoda przemieszczeń w ujęciu macierzowym na ekranie: konstrukcja, jej macierz i trzy ruchy, które zamieniają jedno w drugie. */
import { useMemo } from 'react';
import { RotateCcw, Scissors, Sigma } from 'lucide-react';
import { metodaMacierzowa, wszystkiePrzemieszczenia, zredukowany, type MetodaMacierzowa } from '@strzemie/metody';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakWykresow } from '../ui/znaki.tsx';
import { Arkusz, type PropsMetody } from './Arkusz.tsx';
import { otworzKrok } from './Krok.tsx';
import { KrokiMacierzy } from './KrokiMacierzy.tsx';
import { zJednostka } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { RysunekMacierzy } from './RysunekMacierzy.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { UstawieniaMacierzy } from './UstawieniaMacierzy.tsx';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export function Macierzowa({ podstawa, gora, najwyzej }: PropsMetody) {
  const redukcja = usePrzemieszczenia((s) => s.redukcjaStatyczna);
  const gotowa = useMemo(() => metodaMacierzowa(podstawa.uklad, { redukcja }), [podstawa.uklad, redukcja]);
  if (!gotowa.ok) return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} odpowiedz={<div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>Ta metoda tu nie pasuje</h1><p>{gotowa.powod}</p></div>} />;
  return (
    <Arkusz podstawa={podstawa} uwagi={gotowa.metoda.uwagi} gora={gora} odpowiedz={<Odpowiedz m={gotowa.metoda} podstawa={podstawa} />} dane={<UstawieniaMacierzy litery={podstawa.litery} maPrzegub={maPrzegub(gotowa.metoda)} />}>
      <RysunekMacierzy podstawa={podstawa} metoda={gotowa.metoda} najwyzej={najwyzej} />
      <KrokiMacierzy podstawa={podstawa} metoda={gotowa.metoda} />
    </Arkusz>
  );
}

const maPrzegub = ({ rodzaj, elementy, przemieszczenia }: MetodaMacierzowa): boolean => rodzaj !== 'kratownica' && (elementy.some((e) => e.typ !== 'sztywny') || przemieszczenia.some((p) => p.wPrzegubie));

const rownan = (n: number): string => (n === 1 ? 'Zostaje 1 równanie' : n < 5 ? `Zostają ${n} równania` : `Zostaje ${n} równań`);

function Odpowiedz({ m, podstawa: { przyczyny } }: { m: MetodaMacierzowa; podstawa: Podstawa }) {
  const etap = usePrzemieszczenia((s) => s.etap);
  const n = m.przemieszczenia.length;
  const q = useMemo(() => wszystkiePrzemieszczenia(m, przyczyny, zredukowany(m, przyczyny).q), [m, przyczyny]);
  const przesuwy = m.przemieszczenia.map((p, i) => ({ p, v: p.co === 'fi' ? 0 : wymagane(q[i], 'wartość') }));
  const naj = przesuwy.reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) ? b : a));
  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>
        {etap === 'calosc' ? <>Macierz K ma <span className={css.liczba}>{n} × {n}</span> pól</> : etap === 'skreslona' ? rownan(m.wolne.length)
          : naj.v === 0 ? 'Węzły się tylko obracają' : <>Węzeł {naj.p.wezel} przesuwa się o <span className={css.liczba}>{zJednostka(Math.abs(1000 * naj.v), 'mm')}</span> {naj.p.co === 'u' ? (naj.v > 0 ? 'w prawo' : 'w lewo') : naj.v > 0 ? 'w dół' : 'w górę'}</>}
      </h1>
      {etap === 'calosc' ? <p>Kliknij pręt, a zapalą się pola, do których coś dokłada.</p> : null}
      <Przyciski>
        {etap === 'calosc' ? <Przycisk znak={Scissors} wariant="glowny" onClick={() => ustaw({ etap: 'skreslona', element: null, pole: null })}>Skreśl podpory</Przycisk>
          : etap === 'skreslona' ? <Przycisk znak={Sigma} wariant="glowny" onClick={() => ustaw({ etap: 'rozwiazana', pole: null })}>Rozwiąż</Przycisk>
            : <Przycisk znak={ZnakWykresow} wariant="glowny" onClick={() => otworzKrok('silyElementow')}>Pokaż siły</Przycisk>}
        {etap !== 'calosc' ? <Przycisk znak={RotateCcw} onClick={() => ustaw({ etap: 'calosc' })}>Cała macierz</Przycisk> : null}
      </Przyciski>
    </div>
  );
}

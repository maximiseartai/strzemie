/** Reakcje i siły wewnętrzne: przekrój prowadzony po prętach, odcięta część z siłami, które ją trzymają, i wzory w przedziałach pod rysunkiem. */
import { useMemo } from 'react';
import { najwiekszaSila, odPrzyczyn, silyWPretach, type WzoryPreta } from '@strzemie/metody';
import { Arkusz, type PropsMetody } from './Arkusz.tsx';
import { KrokiWewnetrznych } from './KrokiWewnetrznych.tsx';
import { dana, zJednostka } from './liczby.ts';
import { RysunekPrzekroju, SilyKratownicy } from './RysunekPrzekroju.tsx';
import { usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export function SilyWewnetrzne({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const { przekroj, odwrocone } = usePrzemieszczenia();
  const rachunek = useMemo(() => odPrzyczyn(wynik, podstawa.przyczyny), [wynik, podstawa.przyczyny]);
  const prety = useMemo(() => silyWPretach(rachunek, new Set(odwrocone)), [rachunek, odwrocone]);
  const naj = useMemo(() => najwiekszaSila(prety), [prety]);
  const wybrany = prety.find((q) => q.pret === przekroj?.pret);
  // Bez wskazanego miejsca przekrój stoi tam, o czym mówi odpowiedź.
  const ciecie = wybrany && przekroj ? { wzory: wybrany, x: Math.min(przekroj.x, wybrany.L) } : { wzory: naj?.wzory ?? wymagane(prety[0], 'pręt'), x: naj ? odPoczatku(naj.wzory, naj.punkt.x) : 0 };
  const odpowiedz = (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      {naj === null ? <h1 className={css.zdanie}>W prętach nie ma sił</h1> : naj.co === 'M' ? (
        <h1 className={css.zdanie}>Największy moment <span className={css.liczba}>{zJednostka(Math.abs(naj.punkt.M), 'kNm')}</span> {naKoncu(naj.wzory, naj.punkt.x) ? `${gdzie(naj.wzory, naj.punkt.x)}, pręt ${naj.wzory.pret}` : `w pręcie ${naj.wzory.pret}, ${gdzie(naj.wzory, naj.punkt.x)}`}</h1>
      ) : <h1 className={css.zdanie}>Największa siła <span className={css.liczba}>{zJednostka(Math.abs(naj.punkt.N), 'kN')}</span> {naj.punkt.N > 0 ? 'rozciąga' : 'ściska'} pręt {naj.wzory.pret}</h1>}
      {naj === null && wynik.wyznaczalnosc.stopien === 0 && podstawa.dostepne.length > 0 ? <p>Układ statycznie wyznaczalny odkształca się swobodnie od temperatury i osiadań.</p> : null}
    </div>
  );
  return (
    <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} odpowiedz={odpowiedz}>
      {podstawa.kratownica ? <SilyKratownicy podstawa={podstawa} rachunek={rachunek} najwyzej={najwyzej} /> : <RysunekPrzekroju podstawa={podstawa} rachunek={rachunek} prety={prety} ciecie={ciecie} najwyzej={najwyzej} />}
      <KrokiWewnetrznych podstawa={podstawa} rachunek={rachunek} prety={prety} ciecie={ciecie} />
    </Arkusz>
  );
}

/** Miejsce przecięcia, m od początku pręta w dokumencie. */
export interface Ciecie { wzory: WzoryPreta; x: number }
export const odPoczatku = ({ odKonca, L }: WzoryPreta, x: number): number => (odKonca ? L - x : x);
const naKoncu = ({ L }: WzoryPreta, x: number): boolean => x < 1e-6 || x > L - 1e-6;
export const gdzie = ({ poczatek, koniec, L }: WzoryPreta, x: number): string => (x < 1e-6 ? `w ${poczatek}` : x > L - 1e-6 ? `w ${koniec}` : `${dana(Math.round(x * 1000) / 1000, 'm')} od ${poczatek}`);

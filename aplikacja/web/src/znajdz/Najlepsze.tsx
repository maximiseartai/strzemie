/** Najlepsze belki obok siebie, w jednej skali. Każdą potwierdził już silnik. */
import { odmiana } from '../dane/opisy.ts';
import { ocenaWariantu, type Ustalone } from './praca.ts';
import { RysunekPrzekroju } from './RysunekPrzekroju.tsx';
import { klasa, wartosc, wymiary } from './slowa.ts';
import { useZnajdz } from './stan.ts';
import { klucz } from '@strzemie/edycja/znajdz/wybor';
import css from './najlepsze.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJWYZSZY_RYSUNEK = 88;

export default function Najlepsze({ ustalone: { lista, odrzucone, sprawdzone, wybrana, kryterium } }: { ustalone: Ustalone }) {
  const skala = NAJWYZSZY_RYSUNEK / Math.max(...lista.map((p) => p.h));
  const powody = [...new Set(odrzucone.flatMap((p) => wymagane(ocenaWariantu(p.wariant), 'ocena wariantu').przekroczone))].join(', ').toLocaleLowerCase('pl');
  return (
    <section className={css.najlepsze} aria-label="Najlepsze belki">
      <ol>
        {lista.map((p) => {
          const { koszt, stal } = wymagane(ocenaWariantu(p.wariant), 'ocena wariantu');
          return (
            <li key={klucz(p)}>
              <button type="button" aria-pressed={wybrana !== null && klucz(p) === klucz(wybrana)} onClick={() => useZnajdz.setState({ wskazany: klucz(p) })}>
                <RysunekPrzekroju belka={p.wariant.belka} skala={skala} />
                <span className={css.nazwa}>{wymiary(p)}</span>
                <span className={css.opis}>{klasa(p.fck)}, {p.wariant.belka.nDol}⌀{p.wariant.belka.fiDol}</span>
                <span>{wartosc(kryterium === 'stal' ? stal : koszt, kryterium)}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p>Silnik sprawdził {sprawdzone} {odmiana(sprawdzone, 'belkę', 'belki', 'belek')}, {odrzucone.length === 0 ? 'żadnej nie odrzucił' : `odrzucił ${odrzucone.length}: ${powody}`}.</p>
    </section>
  );
}

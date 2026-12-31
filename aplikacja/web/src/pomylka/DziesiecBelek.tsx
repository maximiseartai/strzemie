import css from './pomylka.module.css';

const BELEK = 10;

const SZEROKOSC = 44;

const CALA = 'M2 6Q22 14 42 6';

const PEKNIETA = 'M2 6L20 7L16 17M42 6L24 7L28 17';

const opis = (peknietych: number): string => (peknietych === 1 ? '1 belka na 10 pęka bez ostrzeżenia' : `${peknietych} na 10 belek pęka bez ostrzeżenia`);

export function DziesiecBelek({ bezOstrzezenia }: { bezOstrzezenia: number }) {
  const peknietych = Math.round(BELEK * bezOstrzezenia);

  return (
    <ul className={css.dziesiec} aria-label={opis(peknietych)}>
      {Array.from({ length: BELEK }, (_, i) => (
        <li key={i} data-peknieta={i < peknietych || undefined} aria-hidden>
          <svg viewBox={`0 0 ${SZEROKOSC} 20`}><path d={i < peknietych ? PEKNIETA : CALA} /></svg>
        </li>
      ))}
    </ul>
  );
}

/** Co robi z przekrojem skręcanie: o ile się obraca i którędy krążą naprężenia. */
import { useMemo } from 'react';
import { geometriaPrzekroju, type NaprezeniaStyczne, type Projekt, type Tablica } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { Pojecie, type UchwytDymkow } from './Dymki.tsx';
import { obrysWSkali, utworzRzut } from './uklad.ts';
import { obrotNaRysunku, petlePrzeplywu, stopnie } from './obrot.ts';
import css from './przekroj.module.css';

const WYSOKOSC = 184;
const MARGINES = 24;

export default function Skrecanie({ szerokosc, projekt, tau, x, stacje, kat, uchwyt }: {
  szerokosc: number; projekt: Projekt; tau: NaprezeniaStyczne; x: number; stacje: Tablica; kat: Tablica; uchwyt: UchwytDymkow;
}) {
  const geometria = useMemo(() => geometriaPrzekroju(projekt.przekroj), [projekt.przekroj]);
  const { od, do: dokad } = geometria.szerokoscCalkowita;
  const kolumna = szerokosc / 2;
  const skala = Math.min((kolumna - 2 * MARGINES) / (dokad - od), (WYSOKOSC - 2 * MARGINES) / geometria.h);
  const rzut = utworzRzut(skala, kolumna / 2 + ((od + dokad) / 2) * skala, (WYSOKOSC + geometria.h * skala) / 2);
  const obrys = obrysWSkali(geometria, rzut);
  const { katowo, powiekszenie } = obrotNaRysunku(stacje, kat, x);
  const petle = petlePrzeplywu(tau.skrecanie, rzut);
  const najwieksze = tau.skrecanie.reduce((m, s) => Math.max(m, s.tau), 0);
  return (
    <svg className={css.rysunek} width={szerokosc} height={WYSOKOSC} role="group" aria-label={`Skręcanie. Obrót ${stopnie(katowo)}, naprężenie styczne do ${zapis(najwieksze, 2)} MPa.`}>
      <path d={obrys} className={css.cien} />
      {/* Dodatni kąt opuszcza stronę dodatnich z, która jest na rysunku po lewej, więc obraca przeciwnie do ruchu wskazówek. */}
      <g transform={`rotate(${-katowo * powiekszenie} ${rzut.z(0)} ${rzut.y(geometria.yc)})`}>
        <path d={obrys} className={css.obrocony} />
        {petle.map((p) => (
          <g key={p.rura}>
            <path d={p.linia} className={css.scianka} strokeWidth={p.grubosc} />
            <path d={p.linia} className={css.przeplyw} />
            {p.groty.map((d) => <path key={d} d={d} className={css.grot} />)}
          </g>
        ))}
      </g>
      <Pojecie
        uchwyt={uchwyt} tytul="Skręcanie"
        tresc={petle.length > 1
          ? 'Naprężenia krążą w każdej części przekroju osobno. Małe pętle dają małe ramię, więc taki przekrój łatwo się skręca.'
          : 'Naprężenia krążą dookoła przekroju, jak w ściance rury. Im więcej betonu obejmuje pętla, tym mniejsze są naprężenia i obrót.'}
      >
        <text x={kolumna + 12} y={WYSOKOSC / 2 - 28} className={css.objasniony}>skręcanie</text>
      </Pojecie>
      <text x={kolumna + 12} y={WYSOKOSC / 2 - 8} className={css.wartosc}>τ {zapis(najwieksze, 2)} MPa</text>
      <text x={kolumna + 12} y={WYSOKOSC / 2 + 12} className={css.wartosc}>obrót {stopnie(katowo)}</text>
      {powiekszenie === 1 ? null : <text x={kolumna + 12} y={WYSOKOSC / 2 + 30} className={css.podpis}>na rysunku ×{zapis(powiekszenie, 0)}</text>}
    </svg>
  );
}

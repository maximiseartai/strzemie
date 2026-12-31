/** To, co na schemacie z zajęć stoi przy prętach: krotność sztywności i temperatury po obu stronach. */
import { zbudujModel } from '@strzemie/uklady';
import { grupaPreta } from '@strzemie/metody';
import { useMemo } from 'react';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { pretNaEkranie, Sztywnosci, type Rzut } from './rysunek/index.ts';
import { temperaturyPreta } from './zadania.ts';
import css from './przemieszczenia.module.css';

export function PodpisyPretow({ podstawa: { uklad, zadanie, przyczyny, EI, litery, kratownica }, rzut }: { podstawa: Podstawa; rzut: Rzut }) {
  const krotnosci = useMemo(() => zbudujModel(uklad).prety.map(({ cechy: c }) => (kratownica ? c.EA : c.E * c.I) / EI), [uklad, EI, kratownica]);
  const t = przyczyny.includes('temperatura') ? zadanie.temperatury : null;
  return (
    <>
      <Sztywnosci uklad={uklad} rzut={rzut} krotnosci={krotnosci} zapis={(k, nr) => (zadanie.profile ? zadanie.profile.grupy[grupaPreta(zadanie.profile, uklad.prety[nr]!.id)]!.profil.nazwa : Math.abs(k - 1) < 1e-6 ? litery : `${W4(k)} ${litery}`)} />
      {kratownica ? (
        <g pointerEvents="none" className={css.nazwyPretow}>
          {uklad.prety.map((p, nr) => {
            const q = pretNaEkranie(uklad, nr, rzut);
            return <text key={p.id} x={q.a[0] + (q.b[0] - q.a[0]) * 0.3 - q.dol[0] * 11} y={q.a[1] + (q.b[1] - q.a[1]) * 0.3 - q.dol[1] * 11 + 4} textAnchor="middle">{p.id}</text>;
          })}
        </g>
      ) : null}
      {t && !kratownica ? (
        <g pointerEvents="none" className={css.temperatury}>
          {uklad.prety.map((p, nr) => {
            const q = pretNaEkranie(uklad, nr, rzut);
            const [gora, dol] = temperaturyPreta(uklad, p, t);
            // Poza środkiem, bo tam stoi zwykle wartość obciążenia.
            const [x, y] = [q.a[0] + (q.b[0] - q.a[0]) * 0.68, q.a[1] + (q.b[1] - q.a[1]) * 0.68];
            return ([[-1, gora], [1, dol]] as const).map(([k, v]) => (
              <text key={`${p.id}-${k}`} x={x + q.dol[0] * k * 20} y={y + q.dol[1] * k * 17 + 4} textAnchor="middle">{dana(v)}°</text>
            ));
          })}
        </g>
      ) : null}
    </>
  );
}

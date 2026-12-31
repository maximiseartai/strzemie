import { useMemo, useState } from 'react';
import { indeksPrzyczyny, jedynkaZMetodySil, nalozenie, tex4, type Drgania, type Oznaczenia } from '@strzemie/metody';
import { wymagane } from '@strzemie/silnik/wspolne';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { grot } from '../schemat/ksztalty.ts';
import type { KrokMetody } from './Krok.tsx';
import { Nalozenie, rownanieTex, Stany, symbolZdjetej } from './KrokiSil.tsx';
import { jestBelka, Plotno } from './Plotno.tsx';
import { lamana, Podpory, Schemat } from './rysunek/index.ts';
import css from './przemieszczenia.module.css';

const [DLUGOSC_PX, OD_MASY_PX, PODPIS_PX] = [34, 9, 14];

export function SilyBezwladnosci({ d: { uklad, stopnie } }: { d: Drgania }) {
  const belka = jestBelka(uklad);

  return (
    <Plotno uklad={uklad} margines={{ gora: 34, prawo: 84, dol: 74, lewo: 60 }} najwyzej={belka ? 150 : 250} opis="Siły bezwładności przyłożone w masach" poczatkowa={420}>
      {(rzut) => (
        <>
          <Schemat uklad={uklad} rzut={rzut} /><Podpory uklad={uklad} rzut={rzut} />
          {stopnie.map((s, i) => {
            const wezel = wymagane(uklad.wezly[s.nr], `węzeł ${s.wezel}`);
            const [x, y] = rzut.px(wezel.x, wezel.y);
            const [ux, uy] = s.kierunek === 'x' ? [1, 0] as const : [0, 1] as const;
            const [ax, ay] = [x + ux * (OD_MASY_PX + DLUGOSC_PX), y + uy * (OD_MASY_PX + DLUGOSC_PX)];

            return (
              <g key={i}>
                <circle className={css.przegubMaly} cx={x} cy={y} r={7} />
                <g className={css.strzalkaSily}><path d={lamana([[x + ux * OD_MASY_PX, y + uy * OD_MASY_PX], [ax - ux * 8, ay - uy * 8]])} /><path d={grot(ax, ay, ux, uy, 10)} /></g>
                <text className={css.kat} x={ax + (ux > 0 ? 6 : 0)} y={ay + (uy > 0 ? PODPIS_PX : 4)} textAnchor={ux > 0 ? 'start' : 'middle'}>B{'₁₂₃₄₅₆₇₈'[i]}(t)</text>
              </g>
            );
          })}
        </>
      )}
    </Plotno>
  );
}

function ZMetodySil({ d, o }: { d: Drgania; o: Oznaczenia }) {
  const [wybrany, wybierz] = useState(0);
  const nr = Math.min(wybrany, d.stopnie.length - 1);
  const stopien = wymagane(d.stopnie[nr], `stopień swobody ${nr + 1}`);
  const wynik = useMemo(() => jedynkaZMetodySil(d, stopien), [d, stopien]);
  const po = useMemo(() => wynik && nalozenie(wynik.metoda, ['sily'], wynik.rownania.X), [wynik]);

  if (!wynik || !po) return <p>Tego układu nie udało się rozłożyć na układ statycznie wyznaczalny.</p>;
  const { metoda: m, rownania: r } = wynik;
  const indeks = indeksPrzyczyny(o, 'sily');

  return (
    <>
      <div className={css.pary} role="group" aria-label="Siła 1 we współrzędnej">
        {d.stopnie.map((_, i) => <button key={i} type="button" aria-pressed={i === nr} onClick={() => wybierz(i)}><span className="tylko-czytnik">Siła 1 w q{i + 1}</span><span aria-hidden><Wzor tex={`q_{${i + 1}}`} /></span></button>)}
      </div>
      <p>Obciążeniem jest tu sama siła 1 przy masie, więc wykres z indeksem {indeks} pochodzi od niej. Zdjęte więzi: {m.zdjete.length}.</p>
      <Stany metoda={m} przyczyny={['sily']} oznaczenia={o} wielkosc="M" />
      <div className={css.uklad}>{m.zdjete.map((_, i) => <Wzor key={i} tex={rownanieTex(m, r, i, 'liczby', indeks)} />)}</div>
      <Wzor tex={r.X.map((x, i) => `X_{${i + 1}} = ${symbolZdjetej(m, i)} = ${tex4(x)}`).join(',\\qquad ')} />
      <Nalozenie metoda={m} r={r} po={po} przyczyny={['sily']} oznaczenia={o} kratownica={false} />
      <p>W następnym kroku mnoży się te wykresy przez siebie i wychodzą podatności.</p>
    </>
  );
}

export const krokJedynek = (d: Drgania, o: Oznaczenia): KrokMetody[] => (d.podstawowy.wyznaczalnosc.stopien === 0 ? [] : [{ id: 'jedynkiMetodaSil', tytul: 'Wykresy od sił 1 z metody sił', tresc: <ZMetodySil d={d} o={o} /> }]);

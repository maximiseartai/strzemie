/** Beton, pręty i strzemiona widziane z boku albo z góry, w skali długości. Nie zależy od obciążeń, więc przeciąganie siły go nie przerysowuje. */
import { memo, useMemo } from 'react';
import { geometriaPrzekroju, miejscaStrzemion, rozmiescPrety, zbudujModel, type Projekt } from '@strzemie/silnik';
import type { OsX } from '../os-x.ts';
import type { Rzut } from '@strzemie/edycja/kierunki';
import css from './schemat.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

interface PropsBelki {
  przekroj: Projekt['przekroj'];
  zbrojenie: Projekt['zbrojenie'];
  projekt: Projekt;
  os: OsX;
  yGora: number;
  yDol: number;
  zaznaczone: string | null;
  rzut: Rzut;
}

export const Belka = memo(function Belka({ przekroj, zbrojenie, projekt, os, yGora, yDol, zaznaczone, rzut }: PropsBelki) {
  const { szerokoscCalkowita: { od: zOd, do: zDo }, srodniki } = useMemo(() => geometriaPrzekroju(przekroj), [przekroj]);
  // Z góry bliższa patrzącemu strona belki jest na dole ekranu.
  const zGory = rzut === 'gory';
  const skalaY = (yDol - yGora) / (zGory ? zDo - zOd : przekroj.h);
  const y = (mm: number) => (zGory ? yGora + (mm - zOd) * skalaY : yDol - mm * skalaY);
  const [lewy, prawy] = [os.doPx(0), os.doPx(os.L)];

  const prety = useMemo(() => {
    const miejsca = rozmiescPrety(projekt);
    return zbrojenie.prety.map((g, i) => ({
      id: g.id, odX: g.odX, doX: Math.min(g.doX, os.L), srednica: g.srednica, poziomy: [...new Set(wymagane(miejsca[i], 'miejsce').map((p) => (zGory ? Math.round(p.z) : p.y)))],
    }));
    // Rozmieszczenie zależy tylko od przekroju, zbrojenia i kruszywa.
  }, [przekroj, zbrojenie, projekt.materialy.kruszywo, os.L, zGory]);

  // Z góry strzemię to kreska przez środnik, a półka wystaje poza nią.
  const [strzemieOd, strzemieDo] = zGory
    ? [Math.max(...srodniki.map((q) => q.z + q.b / 2)) - zbrojenie.otulina, Math.min(...srodniki.map((q) => q.z - q.b / 2)) + zbrojenie.otulina]
    : [przekroj.h - zbrojenie.otulina, zbrojenie.otulina];

  // Miejsca zależą też od podziału prętów, ale nie od obciążenia, więc przeciąganie siły ich nie liczy.
  const miejsca = useMemo(() => miejscaStrzemion(zbudujModel(projekt)), [projekt.belka, przekroj, zbrojenie, projekt.materialy]);
  const strzemiona = miejsca.map(({ indeksStrefy, srednica, x }) => ({
    id: wymagane(zbrojenie.strzemiona[indeksStrefy], 'strefa strzemion').id, klucz: `${indeksStrefy}/${x[0]}`, grubosc: Math.max(srednica * skalaY, 0.9),
    d: x.map((v) => `M${zKropka(os.doPx(v))} ${zKropka(y(strzemieOd))}V${zKropka(y(strzemieDo))}`).join(''),
  }));

  const yPolki = !zGory && przekroj.ksztalt === 'teowy' ? (przekroj.polka === 'gora' ? y(przekroj.h - przekroj.hf) : y(przekroj.hf)) : null;

  return (
    <g>
      <rect className={css.beton} x={lewy} y={yGora} width={prawy - lewy} height={yDol - yGora} />
      {yPolki === null ? null : <line className={css.polka} x1={lewy} x2={prawy} y1={yPolki} y2={yPolki} />}
      {strzemiona.map((s) => (
        <path key={s.klucz} d={s.d} className={css.strzemie} strokeWidth={s.grubosc} data-zaznaczone={s.id === zaznaczone || undefined} />
      ))}
      {prety.map((g) => g.poziomy.map((p) => (
        <line
          key={`${g.id}:${p}`} className={css.pret} data-zaznaczone={g.id === zaznaczone || undefined}
          x1={os.doPx(g.odX) + 2} x2={os.doPx(g.doX) - 2} y1={y(p)} y2={y(p)}
          strokeWidth={Math.max(g.srednica * skalaY, 1.6)}
        />
      )))}
    </g>
  );
}, (a, b) =>
  a.os === b.os && a.rzut === b.rzut && a.przekroj === b.przekroj && a.zbrojenie === b.zbrojenie && a.zaznaczone === b.zaznaczone
  && a.yGora === b.yGora && a.yDol === b.yDol && a.projekt.materialy === b.projekt.materialy);

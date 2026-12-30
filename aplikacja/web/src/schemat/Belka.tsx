/** Beton, pręty i strzemiona widziane z boku, w skali długości. Nie zależy od obciążeń, więc przeciąganie siły go nie przerysowuje. */
import { memo, useMemo } from 'react';
import { rozmiescPrety, type Projekt } from '@strzemie/silnik';
import type { OsX } from '../os-x.ts';
import css from './schemat.module.css';

interface PropsBelki {
  przekroj: Projekt['przekroj'];
  zbrojenie: Projekt['zbrojenie'];
  projekt: Projekt;
  os: OsX;
  yGora: number;
  yDol: number;
  zaznaczone: string | null;
}

export const Belka = memo(function Belka({ przekroj, zbrojenie, projekt, os, yGora, yDol, zaznaczone }: PropsBelki) {
  const skalaY = (yDol - yGora) / przekroj.h;
  const y = (mm: number) => yDol - mm * skalaY;
  const [lewy, prawy] = [os.doPx(0), os.doPx(os.L)];

  const prety = useMemo(() => {
    const miejsca = rozmiescPrety(projekt);
    return zbrojenie.prety.map((g, i) => ({
      id: g.id, odX: g.odX, doX: Math.min(g.doX, os.L), srednica: g.srednica, poziomy: [...new Set(miejsca[i]!.map((p) => p.y))],
    }));
    // Rozmieszczenie zależy tylko od przekroju, zbrojenia i kruszywa.
  }, [przekroj, zbrojenie, projekt.materialy.kruszywo, os.L]);

  const strzemiona = zbrojenie.strzemiona.map((s) => {
    const dl = Math.min(s.doX, os.L) - s.odX;
    const krok = s.rozstaw / 1000;
    const ile = Math.max(Math.floor(dl / krok), 0);
    const start = s.odX + (dl - ile * krok) / 2;
    let d = '';
    for (let i = 0; i <= ile; i++) {
      d += `M${os.doPx(start + i * krok).toFixed(1)} ${y(przekroj.h - zbrojenie.otulina).toFixed(1)}V${y(zbrojenie.otulina).toFixed(1)}`;
    }
    return { id: s.id, d, grubosc: Math.max(s.srednica * skalaY, 0.9) };
  });

  const yPolki = przekroj.ksztalt === 'teowy' ? (przekroj.polka === 'gora' ? y(przekroj.h - przekroj.hf) : y(przekroj.hf)) : null;

  return (
    <g>
      <rect className={css.beton} x={lewy} y={yGora} width={prawy - lewy} height={yDol - yGora} />
      {yPolki === null ? null : <line className={css.polka} x1={lewy} x2={prawy} y1={yPolki} y2={yPolki} />}
      {strzemiona.map((s) => (
        <path key={s.id} d={s.d} className={css.strzemie} strokeWidth={s.grubosc} data-zaznaczone={s.id === zaznaczone || undefined} />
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
  a.os === b.os && a.przekroj === b.przekroj && a.zbrojenie === b.zbrojenie && a.zaznaczone === b.zaznaczone
  && a.yGora === b.yGora && a.yDol === b.yDol && a.projekt.materialy === b.projekt.materialy);

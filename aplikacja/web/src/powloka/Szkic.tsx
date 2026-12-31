/** Płaski rysunek tej samej belki, zanim powstanie bryła. Pusta kartka wyglądałaby na zepsuty program. */
import { Schemat } from '../przyklady/Schemat.tsx';
import { useProjekt } from '../stan/projekt.ts';
import { rzutBelki } from '@strzemie/edycja/kierunki';
import type { useZasloniete } from './uklad.ts';
import css from './uklad.module.css';

export function Szkic({ zaslonieteLewo: left, zaslonietePrawo: right, zaslonietyDol: bottom }: ReturnType<typeof useZasloniete>) {
  const projekt = useProjekt((s) => s.projekt);
  return (
    <div className={css.szkic} style={{ left, right, bottom }}>
      <Schemat projekt={rzutBelki(projekt, 'boku')} szerokosc={SZEROKOSC} />
      <p>Rysuję belkę w 3D</p>
    </div>
  );
}

/** Rysunek powiększa się z miejscem, a proporcje kresek zostają takie jak w galerii. */
const SZEROKOSC = 360;

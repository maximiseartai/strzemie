import { Eye } from 'lucide-react';
import { liczba, zJednostka } from '../format.ts';
import { naPasku, type Skala } from './mapy.ts';
import css from './scena.module.css';

interface Props {
  /** Nazwa mapy. */
  nazwa: string;
  skala: Skala;
  /** Wartość pod kursorem, pokazywana kreską. */
  znacznik: number | null;
  przekracza: boolean;
  /** Otwiera wybór kolorów. */
  onKlik?: (() => void) | undefined;
}

/** Co znaczą kolory na belce. */
export function Legenda({ nazwa, skala, znacznik, przekracza, onKlik }: Props) {
  const [dol, srodek, gora] = skala.kolory;
  const u = znacznik === null || Number.isNaN(znacznik) ? null : Math.min(Math.max(naPasku(skala, znacznik), 0), 1);
  const ponad = przekracza ? <i className={css.ponad} title={skala.ponad} /> : null;
  const tresc = (
    <>
      <b className={css.mapa}>{nazwa}</b>
      <span>{skala.slowoDol} {liczba(skala.dol, skala.wielkosc)}</span>
      <span className={css.pasek}>
        {skala.dol < 0 ? ponad : null}
        <i className={css.gradient} style={{ background: `linear-gradient(in oklab to right, ${dol}, ${srodek}, ${gora})` }} />
        {ponad}
        {u === null ? null : <b className={css.znacznik} style={{ left: `${u * 100}%` }} />}
      </span>
      <span>{skala.slowoGora} {zJednostka(skala.gora, skala.wielkosc)}</span>
    </>
  );

  return onKlik ? <button type="button" className={css.legenda} title="Zmień kolory" onClick={onKlik}><Eye size={16} aria-hidden />{tresc}</button> : <figure className={css.legenda}>{tresc}</figure>;
}

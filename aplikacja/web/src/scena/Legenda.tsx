import { liczba, zJednostka } from '../format.ts';
import { naPasku, type Skala } from './mapy.ts';
import css from './scena.module.css';

/** Pasek kolorów. Nazwę mapy podaje kontrolka obok, a kreska pokazuje wartość pod kursorem. */
export function Legenda({ skala, znacznik, przekracza }: { skala: Skala; znacznik: number | null; przekracza: boolean }) {
  const [dol, srodek, gora] = skala.kolory.map((k) => `var(${k})`);
  const u = znacznik === null || Number.isNaN(znacznik) ? null : Math.min(Math.max(naPasku(skala, znacznik), 0), 1);
  const ponad = przekracza ? <i className={css.ponad} title={skala.ponad} /> : null;
  return (
    <figure className={css.legenda} aria-label={`Skala kolorów: ${skala.tytul}`}>
      <span>{skala.slowoDol} {liczba(skala.dol, skala.wielkosc)}</span>
      <div className={css.pasek}>
        {skala.dol < 0 ? ponad : null}
        <i className={css.gradient} style={{ background: `linear-gradient(in oklab to right, ${dol}, ${srodek}, ${gora})` }} />
        {ponad}
        {u === null ? null : <b className={css.znacznik} style={{ left: `${u * 100}%` }} />}
      </div>
      <span>{skala.slowoGora} {zJednostka(skala.gora, skala.wielkosc)}</span>
    </figure>
  );
}

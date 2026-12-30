import { liczba, jednostka } from '../format.ts';
import { naPasku, zPaska, type Skala } from './mapy.ts';
import css from './scena.module.css';

const PODPISY = [1, 0.75, 0.5, 0.25, 0];

/** Pasek kolorów z podziałką. Znacznik pokazuje wartość pod kursorem. */
export function Legenda({ skala, znacznik }: { skala: Skala; znacznik: number | null }) {
  const [dol, srodek, gora] = skala.kolory.map((k) => `var(${k})`);
  const u = znacznik === null || Number.isNaN(znacznik) ? null : Math.min(Math.max(naPasku(skala, znacznik), -0.035), 1.035);
  return (
    <figure className={css.legenda} aria-label={`Skala kolorów: ${skala.tytul}`}>
      <figcaption>
        {skala.tytul} <span>{jednostka(skala.wielkosc)}</span>
      </figcaption>
      <div className={css.slowo}>{skala.slowoGora}</div>
      <div className={css.skala}>
        <div className={css.pasek}>
          <i className={css.ponad} title={skala.ponad} />
          <i className={css.gradient} style={{ background: `linear-gradient(in oklab to top, ${dol}, ${srodek}, ${gora})` }} />
          {skala.dol < 0 ? <i className={css.ponad} title={skala.ponad} /> : null}
        </div>
        <div className={css.podpisy}>
          {PODPISY.map((p) => (
            <span key={p} style={{ bottom: `${p * 100}%` }}>{liczba(zPaska(skala, p), skala.wielkosc)}</span>
          ))}
          {u === null ? null : <b className={css.znacznik} style={{ bottom: `${u * 100}%` }} />}
        </div>
      </div>
      <div className={css.slowo}>{skala.slowoDol}</div>
    </figure>
  );
}

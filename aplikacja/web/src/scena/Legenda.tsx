import { jednostka, liczba, zJednostka } from '../format.ts';
import { naPasku, zPaska, type Skala } from './mapy.ts';
import css from './scena.module.css';

const PODPISY = [1, 0.5, 0];

/** Pasek kolorów z podziałką. Znacznik pokazuje wartość pod kursorem. Tytuł z jednostką jest potrzebny tylko obok innych skal. */
export function Legenda({ skala, znacznik, zTytulem }: { skala: Skala; znacznik: number | null; zTytulem: boolean }) {
  const [dol, srodek, gora] = skala.kolory.map((k) => `var(${k})`);
  const u = znacznik === null || Number.isNaN(znacznik) ? null : Math.min(Math.max(naPasku(skala, znacznik), -0.035), 1.035);
  return (
    <figure className={css.legenda} aria-label={`Skala kolorów: ${skala.tytul}`}>
      {zTytulem ? <figcaption>{skala.tytul} <span>{jednostka(skala.wielkosc)}</span></figcaption> : null}
      {skala.slowoGora ? <div className={css.slowo}>{skala.slowoGora}</div> : null}
      <div className={css.skala}>
        <div className={css.pasek}>
          <i className={css.ponad} title={skala.ponad} />
          <i className={css.gradient} style={{ background: `linear-gradient(in oklab to top, ${dol}, ${srodek}, ${gora})` }} />
          {skala.dol < 0 ? <i className={css.ponad} title={skala.ponad} /> : null}
        </div>
        <div className={css.podpisy}>
          {PODPISY.map((p) => (
            <span key={p} style={{ bottom: `${p * 100}%` }}>{(p === 1 && !zTytulem ? zJednostka : liczba)(zPaska(skala, p), skala.wielkosc)}</span>
          ))}
          {u === null ? null : <b className={css.znacznik} style={{ bottom: `${u * 100}%` }} />}
        </div>
      </div>
      {skala.slowoDol ? <div className={css.slowo}>{skala.slowoDol}</div> : null}
    </figure>
  );
}

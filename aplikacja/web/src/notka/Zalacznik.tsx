/** Pełny tok obliczeń jednego warunku. Każdy krok jest osobną częścią, więc wzór nigdy nie przełamuje się między kartkami. */
import type { Krok, Sprawdzenie } from '@strzemie/silnik';
import { wykorzystanie, zJednostka } from '../format.ts';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { relacja, zapiszPare, zapiszWynik } from '../obliczenia/zapis.ts';
import { useSlad } from '../stan/analiza.ts';
import { Kawalki } from './Strony.tsx';
import css from './notka.module.css';

export function Zalacznik({ s }: { s: Sprawdzenie }) {
  const kroki = useSlad(s.id);
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  const [pierwszy, ...reszta] = kroki;
  return (
    <Kawalki>
      <div className={css.poczatekSladu}>
        <p>
          <strong>{para.wartosc} {relacja(s.wartosc, s.granica, s.warunek)} {para.granica}, {wykorzystanie(s.wytezenie)}{s.x === null ? '' : ` w x = ${zJednostka(s.x, 'polozenie')}`}.</strong> {s.opis}
        </p>
        {pierwszy ? <KrokSladu k={pierwszy} /> : null}
      </div>
      {reszta.map((k, i) => <KrokSladu key={i} k={k} />)}
    </Kawalki>
  );
}

function KrokSladu({ k }: { k: Krok }) {
  return (
    <div className={css.krok}>
      <div>{k.opis} <i>{k.punkt}</i></div>
      <div className={css.krokWynik}><Wzor tex={`${k.symbol} =`} /> <b>{zapiszWynik(k.wynik, k.jednostka)}</b></div>
      <div className={css.krokWzory}>
        <Wzor tex={k.wzor} className={css.wzor} />
        <Wzor tex={k.podstawienie} />
      </div>
    </div>
  );
}

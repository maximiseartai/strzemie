/** Pełny tok obliczeń jednego warunku. Każdy krok jest osobną częścią, więc wzór nigdy nie przełamuje się między kartkami. */
import type { ReactNode } from 'react';
import type { Krok, Sprawdzenie } from '@strzemie/silnik';
import { wykorzystanie, zJednostka } from '../format.ts';
import { useKroki } from '../obliczenia/kroki.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { relacja, zapiszPare, zapiszWynik } from '../obliczenia/zapis.ts';
import { Kawalki } from './Strony.tsx';
import css from './notka.module.css';

export function Zalacznik({ s }: { s: Sprawdzenie }) {
  return <Kawalki>{czesciWarunku(s, useKroki(s.id))}</Kawalki>;
}

export function czesciWarunku(s: Sprawdzenie, [pierwszy, ...reszta]: readonly Krok[], naglowek: ReactNode = null): ReactNode[] {
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  return [
    <div key={s.id}>
      {naglowek}
      <div className={css.poczatekSladu}>
        <p>
          <strong>{para.wartosc} {relacja(s.wartosc, s.granica, s.warunek)} {para.granica}, {wykorzystanie(s.wytezenie)}{s.x === null ? '' : ` w x = ${zJednostka(s.x, 'polozenie')}`}.</strong> <Tekst>{s.opis}</Tekst>
        </p>
        {pierwszy ? <KrokSladu k={pierwszy} /> : null}
      </div>
    </div>,
    ...reszta.map((k, i) => <KrokSladu key={`${s.id}-${i}`} k={k} />),
  ];
}

export function KrokSladu({ k }: { k: Krok }) {
  return (
    <div className={css.krok} data-krok={k.wzor.startsWith(`${k.symbol} =`) ? 'rownanie' : 'osobno'}>
      <div><Tekst>{k.opis}</Tekst> <i>{k.punkt}</i></div>
      <div className={css.krokWynik}><Wzor tex={`${k.symbol} =`} /> <b>{zapiszWynik(k.wynik, k.jednostka)}</b></div>
      <div className={css.krokWzory}>
        <Wzor tex={k.wzor} className={css.wzor} />
        <Wzor tex={k.podstawienie} />
      </div>
    </div>
  );
}

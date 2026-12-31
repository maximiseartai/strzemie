/** Kilka wykresów na tym samym układzie: w ramie obok siebie, a w belce jeden pod drugim, bo mają wspólną oś. */
import type { ReactNode } from 'react';
import type { Rachunek, Uklad } from '@strzemie/uklady';
import type { Oznaczenia } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import type { ZnakStanu } from './kolory-stanow.ts';
import { W4 } from './liczby.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { Podpory, Przeguby, Schemat, SilyWPretach, skalaWykresu, Wykres, type Rzut, type WielkoscWykresu } from './rysunek/index.ts';
import css from './przemieszczenia.module.css';

export interface WykresStanu {
  klucz: string;
  /** LaTeX nad rysunkiem. */
  nazwa: string;
  opis: string;
  rachunek: Rachunek;
  wielkosc: WielkoscWykresu;
  stan?: ZnakStanu | undefined;
  /** Rzędne podane jako wielokrotność tej liczby, na przykład EI. */
  przez?: number;
}

/** Końcowy wykres M, T albo N z literą, której używa uczelnia. */
export const wykresKoncowy = (wielkosc: WielkoscWykresu, { poprzeczna }: Oznaczenia, rachunek: Rachunek): WykresStanu => {
  const litera = wielkosc === 'V' ? poprzeczna : wielkosc;
  return { klucz: wielkosc, nazwa: `${litera}\\;[\\text{${wielkosc === 'M' ? 'kNm' : 'kN'}}]`, opis: `Wykres ${litera} po nałożeniu`, rachunek, wielkosc };
};

/** @param uklad to, co jest pod wykresem, na przykład układ bez zdjętych więzi. @param puste czy pokazać wykres, który ma same zera. @param nad to, co leży na wykresach */
export function Wykresy({ uklad, stany, puste = false, nad }: { uklad: Uklad; stany: readonly WykresStanu[]; puste?: boolean; nad?: (rzut: Rzut) => ReactNode }) {
  const belka = jestBelka(uklad);
  return (
    <div className={css.stany} data-belka={belka || undefined} data-szeroko={stany.some((s) => s.wielkosc === 'N' && stany.length === 1) || undefined}>
      {stany.map(({ klucz, nazwa, opis, rachunek, wielkosc, stan, przez = 1 }) => {
        const skala = skalaWykresu(rachunek.wynik, rachunek.stan, wielkosc, 38);
        if (skala === 0 && !puste) return null;
        const kratownica = wielkosc === 'N' && rachunek.wynik.model.prety.every((p) => p.dane.praca === 'osiowa');
        return (
          <figure key={klucz} data-stan={stan}>
            <figcaption><Wzor tex={nazwa} />{skala === 0 ? <span>same zera</span> : null}</figcaption>
            <Plotno uklad={uklad} margines={belka ? { gora: 60, prawo: 40, dol: 62, lewo: 40 } : { gora: 54, prawo: 92, dol: 46, lewo: 88 }} najwyzej={belka ? 134 : 270} opis={opis} poczatkowa={340}>
              {(rzut) => (
                <>
                  {kratownica ? <SilyWPretach wynik={rachunek.wynik} stan={rachunek.stan} rzut={rzut} zapis={W4} /> : <Schemat uklad={uklad} rzut={rzut} cien />}
                  <Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />
                  {kratownica ? null : <Wykres wynik={rachunek.wynik} stan={rachunek.stan} wielkosc={wielkosc} rzut={rzut} skala={skala} zapis={(v) => W4(v / przez)} />}
                  {nad?.(rzut)}
                </>
              )}
            </Plotno>
          </figure>
        );
      })}
    </div>
  );
}

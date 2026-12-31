/** Kontrola kinematyczna: przemieszczenie, które znamy, policzone jeszcze raz na innym układzie podstawowym. Ta sama dla każdej metody. */
import { bezResztek } from '@strzemie/uklady';
import type { WiezUkladu } from '@strzemie/uklady';
import { doCyfr, kluczWiezi, PROG_KONTROLI, tex4, texNazwy, type Kontrola } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Segmenty, Wybor } from '../ui/index.tsx';
import type { KrokMetody } from './Krok.tsx';
import { Mnozenie } from './Mnozenie.tsx';
import type { Podstawa } from './obliczenia.ts';
import { maPozostale, PozostaleSkladniki } from './Skladniki.tsx';
import { ustaw } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { wPlaszczyznie } from './w-plaszczyznie.ts';

/** Od siły rzędna wykresu ma metry, a od momentu nie ma jednostki. */
export const jednostkaWykresu = (w: WiezUkladu): string => (w.ruch === 'wokolZ' || w.ruch === 'obrot' ? '–' : 'm');

/** Węzeł, przy którym więź jest. Dla przegubu to węzeł na końcu pręta. */
export const wezelWiezi = ({ uklad }: { uklad: Podstawa['uklad'] }) => (w: WiezUkladu): string => {
  if (w.co === 'podpora') return w.wezel;
  if (w.co === 'lacznik') return w.lacznik;
  const p = wymagane(uklad.prety.find((q) => q.id === w.pret), 'pręt');
  return w.koniec === 'od' ? p.od : p.do;
};

/** Dwie cyfry błędu w %. Poniżej tysięcznej procenta to już zaokrąglenia komputera, a nie rachunku. */
export const doProcentu = (v: number): number => (v < 1e-3 ? 0 : doCyfr(v, 2));

/** @param wybrana klucz więzi, której przemieszczenie sprawdzamy. null = pierwsza */
export function krokKontroli({ uklad, EI, litery, kratownica }: Podstawa, mozliwe: readonly Kontrola[], wybrana: string | null, wstep: string): KrokMetody {
  const krok = { id: 'kontrola', tytul: 'Kontrola kinematyczna' };
  const k = mozliwe.find((q) => kluczWiezi(q.wiez) === wybrana) ?? mozliwe[0];
  if (!k) return { ...krok, tresc: <p>W tym układzie nie zostało przemieszczenie, które byłoby znane i niezerowe w rachunku.</p> };
  const nazwaWezla = wezelWiezi({ uklad });
  const symbol = (w: WiezUkladu) => (w.co === 'koniec' ? (w.ruch === 'wzdluz' ? `\\Delta_{${texNazwy(w.pret)}}` : `\\Delta\\varphi_{${texNazwy(nazwaWezla(w))}}`) : `${wPlaszczyznie(w.ruch, { x: 'u', y: 'v', wokolZ: '\\varphi' })}_{${texNazwy(nazwaWezla(w))}}`);
  const opcje = mozliwe.map((q) => ({ wartosc: kluczWiezi(q.wiez), etykieta: slowami(q.wiez, nazwaWezla) }));
  const wybor = { nazwa: 'Znane przemieszczenie', wartosc: kluczWiezi(k.wiez), opcje, onZmiana: (id: string) => ustaw({ kontrola: id }) };
  const M = kratownica ? 'N' : 'M';
  const dobrze = k.blad <= PROG_KONTROLI;
  return {
    ...krok, wynik: `\\text{błąd } ${tex4(doProcentu(k.blad))}\\%`,
    tresc: (
      <>
        {mozliwe.length > 1 ? <div className={css.waskie}>{mozliwe.length > 4 ? <Wybor {...wybor} /> : <Segmenty {...wybor} />}</div> : null}
        <p>{wstep}</p>
        <Mnozenie
          key={kluczWiezi(k.wiez)} rzeczywisty={k.rzeczywisty} jednostkowy={k.jednostkowy} praca={k.praca} EI={EI} litery={litery}
          nazwy={{ rzeczywisty: `${M}^{(n)}`, jednostkowy: `\\bar{${M}}^{(0)}`, wynik: symbol(k.wiez) }} jednostki={kratownica ? { rzeczywisty: 'kN', jednostkowy: '–' } : { rzeczywisty: 'kNm', jednostkowy: jednostkaWykresu(k.wiez) }}
        />
        {maPozostale(k.praca) ? <PozostaleSkladniki praca={k.praca} uklad={k.jednostkowy.wynik.model.uklad} EI={EI} litery={litery} jednostka="10⁻³" /> : null}
        <Wzor tex={`${symbol(k.wiez)} = \\frac{${tex4(doCyfr(bezResztek(k.praca.razem, k.najwiekszy) * EI, 2))}}{${litery}} \\approx ${tex4(k.znane)}, \\qquad \\text{błąd} = \\frac{${tex4(doCyfr(Math.abs(bezResztek(k.reszta, k.najwiekszy)) * EI, 2))}}{${tex4(k.najwiekszy * EI)}} \\cdot 100\\% = ${tex4(doProcentu(k.blad))}\\%`} />
        <p data-dobrze={dobrze || undefined}>{dobrze ? 'Do 1% największego składnika to zaokrąglenie, więc rozwiązanie jest dobre.' : 'Ponad 1% największego składnika to już nie zaokrąglenie. Gdzieś jest błąd.'}</p>
      </>
    ),
  };
}

const slowami = (w: WiezUkladu, wezel: (w: WiezUkladu) => string): string => (w.co === 'koniec' ? (w.ruch === 'wzdluz' ? `pręt ${w.pret}` : `kąt w ${wezel(w)}`) : `${wPlaszczyznie(w.ruch, { x: 'poziomo', y: 'pionowo', wokolZ: 'obrót' })} w ${wezel(w)}`);

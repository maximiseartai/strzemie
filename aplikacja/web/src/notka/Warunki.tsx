/** Tabela warunków: skrót na pierwszą stronę i pełny wykaz dalej. */
import type { ReactNode } from 'react';
import type { Projekt, Sprawdzenie } from '@strzemie/silnik';
import { NAZWA_STANU, wykorzystanie, zJednostka } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { relacja, zapiszPare } from '../obliczenia/zapis.ts';
import { przyjeteZdecydowalo } from '../powloka/przyjete.ts';
import { jestPytaniem, nazwaOceny, widoczny, wymagaZdania } from '../powloka/werdykt.ts';
import { porcjeNaKartke } from './strony.ts';
import { Kawalki } from './Strony.tsx';
import { skrotWarunkow } from './tresc.ts';
import css from './notka.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** Słowo stoi tylko tam, gdzie trzeba spojrzeć. Spełniony warunek mówi za siebie procentem. */
const ocena = (s: Sprawdzenie): string => (s.status === 'spelnione' ? '' : nazwaOceny(s));

/**
 * `rady` mówi, przy ilu pierwszych warunkach stoi rada. Reszta przekroczonych ma ją w pełnej tabeli, na dalszych stronach.
 * Założenie programu, które zdecydowało o wyniku, stoi razem z radą.
 */
export function SkrotWarunkow({ projekt, sprawdzenia, rady, gesto }: { projekt: Projekt; sprawdzenia: readonly Sprawdzenie[]; rady: number; gesto: boolean }) {
  const { wiersze, konstrukcja: { spelnione, wszystkie } } = skrotWarunkow(sprawdzenia);
  const zRada = new Set(wiersze.filter(wymagaZdania).slice(0, rady).map((s) => s.id));
  return (
    <Tabela gesto={gesto}>
      {wiersze.map((s) => (
        <Wiersz
          key={s.id} s={s} calosc="cała belka" dopisek={zIlu(s.ile)}
          rada={zRada.has(s.id) ? [s.opis, przyjeteZdecydowalo(s, projekt)?.tekst].filter(Boolean).join(' ') : null}
        />
      ))}
      {wszystkie > 0 ? (
        <tr data-status={spelnione === wszystkie ? 'spelnione' : 'przekroczone'}>
          <th scope="row">Zasady konstrukcyjne <i>8.2, 9.2</i></th>
          <td colSpan={3}>spełnione {spelnione} z {wszystkie}</td>
          <td className={css.ocena}>{spelnione === wszystkie ? '' : NAZWA_STANU.zle}</td>
        </tr>
      ) : null}
    </Tabela>
  );
}

/** Wysokości z `notka.module.css`, px: wiersz tekstu, światło wiersza tabeli i miejsce na tabelę pod tytułem kartki i nagłówkiem. */
const LINIA = 18.2;
const SWIATLO = 9;
const NA_TABELE = 880;
/** Tyle znaków mieści się w najwęższym przypadku w kolumnie nazw i w całym wierszu. */
const ZNAKOW = { nazwa: 42, wiersz: 100 };

function wysokoscWiersza(s: Sprawdzenie): number {
  const linii = (znakow: number, wLinii: number) => Math.ceil(znakow / wLinii);
  const nazwa = s.nazwa.length + s.punkt.length + 1;
  if (!widoczny(s)) return linii(nazwa + s.opis.length, ZNAKOW.wiersz) * LINIA + SWIATLO;
  return linii(nazwa, ZNAKOW.nazwa) * LINIA + SWIATLO + (wymagaZdania(s) ? linii(s.opis.length, ZNAKOW.wiersz) * LINIA + SWIATLO / 2 : 0);
}

export function WszystkieWarunki({ sprawdzenia, calosc = 'cała belka', tytul }: { sprawdzenia: readonly (Sprawdzenie & { ile?: number })[]; calosc?: string; tytul?: string }) {
  return (
    <Kawalki>
      {porcjeNaKartke(sprawdzenia, wysokoscWiersza, NA_TABELE).map((p, i) => (
        <div key={wymagane(p[0], 'wartość').id}>
          {tytul && i === 0 ? <h3>{tytul}</h3> : null}
          <Tabela>{p.map((s) => <Wiersz key={s.id} s={s} calosc={calosc} dopisek={zIlu(s.ile)} rada={wymagaZdania(s) ? s.opis : null} />)}</Tabela>
        </div>
      ))}
    </Kawalki>
  );
}

function Tabela({ gesto = false, children }: { gesto?: boolean; children: ReactNode }) {
  return (
    <table className={css.tabela} data-warunki="" data-gesto={gesto || undefined}>
      <thead>
        <tr><th scope="col">Warunek</th><th scope="col">Wartość i granica</th><th scope="col">x</th><th scope="col">Wykorzystanie</th><th scope="col" className={css.ocena}><span className="tylko-czytnik">Ocena</span></th></tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

const zIlu = (ile = 1): string => (ile > 1 ? `, najgorsze z ${ile}` : '');

function Wiersz({ s, calosc, dopisek, rada }: { s: Sprawdzenie; calosc: string; dopisek: string; rada: string | null }) {
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  const czesc = Number.isFinite(s.wytezenie) ? Math.min(Math.max(s.wytezenie, 0), 1) : 0;
  if (!widoczny(s)) {
    return (
      <tr data-status={s.status}>
        <th scope="row" colSpan={5}>{s.nazwa} <i>{s.punkt}</i> <Tekst>{s.opis}</Tekst></th>
      </tr>
    );
  }
  return (
    <>
      <tr data-status={jestPytaniem(s) ? 'pytanie' : s.status}>
        <th scope="row">{s.nazwa}{dopisek} <i>{s.punkt}</i></th>
        <td>{para.wartosc} {relacja(s.wartosc, s.granica, s.warunek)} {para.granica}</td>
        <td>{s.x === null ? calosc : zJednostka(s.x, 'polozenie')}</td>
        <td><span className={css.miernik}><span style={{ width: `${czesc * 100}%` }} /></span><b>{wykorzystanie(s.wytezenie)}</b></td>
        <td className={css.ocena}>{ocena(s)}</td>
      </tr>
      {rada ? <tr className={css.podWierszem}><td colSpan={5}><Tekst>{rada}</Tekst></td></tr> : null}
    </>
  );
}

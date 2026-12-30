/** Tabela warunków: skrót na pierwszą stronę i pełny wykaz dalej. */
import type { ReactNode } from 'react';
import type { Sprawdzenie } from '@strzemie/silnik';
import { NAZWA_STANU, wykorzystanie, zJednostka } from '../format.ts';
import { relacja, zapiszPare } from '../obliczenia/zapis.ts';
import { porcje } from './strony.ts';
import { Kawalki } from './Strony.tsx';
import { skrotWarunkow } from './tresc.ts';
import css from './notka.module.css';

/** Słowo stoi tylko tam, gdzie trzeba spojrzeć. Spełniony warunek mówi za siebie procentem. */
const OCENA: Record<Sprawdzenie['status'], string> = { spelnione: '', blisko: NAZWA_STANU.blisko, przekroczone: NAZWA_STANU.zle, nieDotyczy: '' };

export function SkrotWarunkow({ sprawdzenia }: { sprawdzenia: readonly Sprawdzenie[] }) {
  const { wiersze, konstrukcja: { spelnione, wszystkie } } = skrotWarunkow(sprawdzenia);
  return (
    <Tabela>
      {wiersze.map(({ s, ile }) => <Wiersz key={s.id} s={s} dopisek={ile > 1 ? `, najgorsze z ${ile}` : ''} />)}
      {wszystkie > 0 ? (
        <tr data-status={spelnione === wszystkie ? 'spelnione' : 'przekroczone'}>
          <th scope="row">Zasady konstrukcyjne <i>8.2, 9.2</i></th>
          <td colSpan={3}>spełnione {spelnione} z {wszystkie}</td>
          <td className={css.ocena}>{spelnione === wszystkie ? OCENA.spelnione : OCENA.przekroczone}</td>
        </tr>
      ) : null}
    </Tabela>
  );
}

export function WszystkieWarunki({ sprawdzenia }: { sprawdzenia: readonly Sprawdzenie[] }) {
  return <Kawalki>{porcje(sprawdzenia, 32).map((p) => <Tabela key={p[0]!.id}>{p.map((s) => <Wiersz key={s.id} s={s} dopisek="" />)}</Tabela>)}</Kawalki>;
}

function Tabela({ children }: { children: ReactNode }) {
  return (
    <table className={css.tabela} data-warunki="">
      <thead>
        <tr><th scope="col">Warunek</th><th scope="col">Wartość i granica</th><th scope="col">x</th><th scope="col">Wykorzystanie</th><th scope="col" className={css.ocena}><span className="tylko-czytnik">Ocena</span></th></tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

function Wiersz({ s, dopisek }: { s: Sprawdzenie; dopisek: string }) {
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  const dotyczy = s.status !== 'nieDotyczy';
  const czesc = Number.isFinite(s.wytezenie) ? Math.min(Math.max(s.wytezenie, 0), 1) : 0;
  if (!dotyczy) {
    return (
      <tr data-status={s.status}>
        <th scope="row" colSpan={5}>{s.nazwa} <i>{s.punkt}</i> {s.opis}</th>
      </tr>
    );
  }
  return (
    <>
      <tr data-status={s.status}>
        <th scope="row">{s.nazwa}{dopisek} <i>{s.punkt}</i></th>
        <td>{para.wartosc} {relacja(s.wartosc, s.granica, s.warunek)} {para.granica}</td>
        <td>{s.x === null ? 'cała belka' : zJednostka(s.x, 'polozenie')}</td>
        <td><span className={css.miernik}><span style={{ width: `${czesc * 100}%` }} /></span><b>{wykorzystanie(s.wytezenie)}</b></td>
        <td className={css.ocena}>{OCENA[s.status]}</td>
      </tr>
      {s.status === 'przekroczone' ? <tr className={css.podWierszem}><td colSpan={5}>{s.opis}</td></tr> : null}
    </>
  );
}

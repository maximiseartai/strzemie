/** Wiersze i rozwijane części wspólne dla wszystkich źródeł. */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Accordion } from '@base-ui/react/accordion';
import { ChevronDown, List } from 'lucide-react';
import { zapis } from '../format.ts';
import { Przycisk } from '../ui/index.tsx';
import type { Pominiete } from './typy.ts';
import css from './sprawdzenie.module.css';

export interface Komorka { nazwa: string; wartosc: ReactNode }

/** Nagłówki nad listą. Każda komórka ma też własną nazwę dla czytnika, a na telefonie widać ją przy liczbie. */
export function Lista({ kolumny, children }: { kolumny: readonly string[]; children: ReactNode }) {
  return (
    <Accordion.Root multiple className={css.lista} style={{ '--ile': kolumny.length } as CSSProperties}>
      <div className={css.kolumny} aria-hidden><span />{kolumny.map((k) => <span key={k}>{k}</span>)}<span /></div>
      {children}
    </Accordion.Root>
  );
}

export function Wiersz({ id, nazwa, komorki, children }: { id: string; nazwa: ReactNode; komorki: readonly Komorka[]; children: ReactNode }) {
  return (
    <Accordion.Item value={id} className={css.pozycja}>
      <Accordion.Header render={<h3 />}>
        <Accordion.Trigger className={css.naglowek}>
          <span className={css.nazwa}>{nazwa}</span>
          {komorki.map((k) => <span key={k.nazwa} className={css.komorka}><span className={css.nazwaKomorki}>{k.nazwa} </span>{k.wartosc}</span>)}
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className={css.rozwiniecie}><div className={css.tresc}>{children}</div></Accordion.Panel>
    </Accordion.Item>
  );
}

export function Zwiniete({ nazwa, children }: { nazwa: string; children: ReactNode }) {
  const [otwarte, ustaw] = useState(false);
  return (
    <section>
      <h3><Przycisk znak={List} rozwija aria-expanded={otwarte} onClick={() => ustaw(!otwarte)}>{nazwa}</Przycisk></h3>
      {otwarte ? children : null}
    </section>
  );
}

export function Pominiete({ nazwa, lista }: { nazwa: string; lista: readonly Pominiete[] }) {
  return (
    <Zwiniete nazwa={`${nazwa}, ${zapis(lista.reduce((s, p) => s + p.liczba, 0), 0)}`}>
      <ul className={css.powody}>{lista.map((p) => <li key={p.powod}><span className="liczby">{zapis(p.liczba, 0)}</span><span><Indeksy>{p.powod}</Indeksy></span></li>)}</ul>
    </Zwiniete>
  );
}

/** Symbol z indeksem zapisany jako `V_Rd,max`. */
export const Indeksy = ({ children }: { children: string }) => children.split(/(?<=[A-Za-zα-ω])_([A-Za-z]+(?:,[a-z]+)?)/).map((t, i) => (i % 2 ? <sub key={i}>{t}</sub> : t));

export const Odnosnik = ({ url, children }: { url: string; children: ReactNode }) => <a className={css.odnosnik} href={url} target="_blank" rel="noreferrer">{children}</a>;

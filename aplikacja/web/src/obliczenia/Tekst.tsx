/** Zdanie z silnika na ekranie i na papierze. */
import { Fragment } from 'react';
import { rozbijTekst } from './zapis.ts';

export const Tekst = ({ children }: { children: string }) =>
  // Zdanie nie ma części z własną tożsamością, więc kluczem jest miejsce.
  rozbijTekst(children).map(({ tekst, indeks }, i) => <span key={i}>{tekst}{indeks ? <sub>{indeks}</sub> : null}</span>);

/** Symbol z indeksem w nagłówku. Bez własnych elementów, więc dziedziczy wygląd miejsca, w którym stoi. */
export const Symbol = ({ children }: { children: string }) =>
  rozbijTekst(children).map(({ tekst, indeks }, i) => <Fragment key={i}>{tekst}{indeks ? <sub>{indeks}</sub> : null}</Fragment>);

/** Zdanie z silnika na ekranie i na papierze. */
import { rozbijTekst } from './zapis.ts';

export const Tekst = ({ children }: { children: string }) =>
  // Zdanie nie ma części z własną tożsamością, więc kluczem jest miejsce.
  rozbijTekst(children).map(({ tekst, indeks }, i) => <span key={i}>{tekst}{indeks ? <sub>{indeks}</sub> : null}</span>);

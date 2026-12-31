/** Pola liczbowe, do których można wpisać kilka wartości naraz. Pierwszy znak spoza liczby zamienia pole w zwykły tekst. */
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Projekt } from '@strzemie/silnik';
import { useProjekt } from '../stan/projekt.ts';
import { odwolajGest, zmienRaz } from './edycja.ts';
import { TrescUwagi } from './pola.tsx';
import type { Odczyt } from './zapis-razem.ts';
import css from './dane.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props<T> {
  /** Nazwa dla czytnika ekranu. */
  nazwa: string;
  znaki: RegExp;
  czytaj: (tekst: string) => Odczyt<T>;
  zmiana: (wartosc: T) => (p: Projekt) => Projekt;
  children: ReactNode;
}

interface Zapis {
  tekst: string;
  /** Pole, od którego zaczęło się pisanie. Tekst staje dokładnie na nim. */
  pole: HTMLInputElement;
  blad: string | null;
}

export function ZapisRazem<T>({ nazwa, znaki, czytaj, zmiana, children }: Props<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const [zapis, ustaw] = useState<Zapis | null>(null);

  const zacznij = (e: KeyboardEvent) => {
    const pole = e.target;
    if (zapis || e.metaKey || e.ctrlKey || e.altKey || !znaki.test(e.key)) return;
    if (!(pole instanceof HTMLInputElement) || pole.ariaRoleDescription !== 'Number field') return;
    e.preventDefault();
    e.stopPropagation();
    const { value, selectionStart, selectionEnd } = pole;
    // Pierwsza liczba trafiła już do belki sama. Wychodząc z pola, zapisze się jeszcze raz, więc wycofujemy ją dopiero potem.
    const wpisana = useProjekt.getState().gest !== null;
    pole.blur();
    if (wpisana) odwolajGest();
    ustaw({ tekst: value.slice(0, selectionStart ?? 0) + e.key + value.slice(selectionEnd ?? 0), pole, blad: null });
  };

  const zatwierdz = () => {
    if (!zapis) return;
    const odczyt = czytaj(zapis.tekst);
    if (!odczyt.ok) return ustaw({ ...zapis, blad: odczyt.blad });
    zmienRaz(zmiana(odczyt.wartosc));
    ustaw(null);
  };

  return (
    <div ref={ref} className={css.zapisRazem} onKeyDownCapture={zacznij}>
      {children}
      {zapis ? <Tekst nazwa={nazwa} zapis={zapis} onZmiana={(tekst) => ustaw({ ...zapis, tekst, blad: null })} onKoniec={zatwierdz} onPorzuc={() => ustaw(null)} dobry={() => czytaj(zapis.tekst).ok} /> : null}
    </div>
  );
}

interface PropsTekstu {
  nazwa: string;
  zapis: Zapis;
  onZmiana: (tekst: string) => void;
  onKoniec: () => void;
  onPorzuc: () => void;
  dobry: () => boolean;
}

function Tekst({ nazwa, zapis: { tekst, pole: podSpodem, blad }, onZmiana, onKoniec, onPorzuc, dobry }: PropsTekstu) {
  const ref = useRef<HTMLInputElement>(null);
  const idBledu = useId();
  useLayoutEffect(() => {
    const pole = wymagane(ref.current, 'element strony');
    pole.focus({ preventScroll: true });
    pole.setSelectionRange(pole.value.length, pole.value.length);
  }, []);
  // Uwagi nad polem pojawiają się i znikają, więc miejsce mierzymy po każdej zmianie.
  useLayoutEffect(() => {
    const pole = wymagane(ref.current, 'element strony');
    pole.style.top = `${wymagane(podSpodem.parentElement, 'wiersz pola').getBoundingClientRect().top - wymagane(pole.offsetParent, 'ramka pola').getBoundingClientRect().top}px`;
  });
  return (
    <>
      <input
        ref={ref} className={`${css.tekst} ${css.zapis}`} aria-label={nazwa} autoComplete="off" spellCheck={false} value={tekst}
        aria-invalid={blad ? true : undefined} aria-describedby={blad ? idBledu : undefined}
        onChange={(e) => onZmiana(e.target.value)}
        onBlur={onKoniec}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onPorzuc();
          } else if (e.key === 'Enter' && !dobry()) {
            // Zły zapis zatrzymuje kursor w polu. Dobry zapisze się przy przejściu do następnego.
            e.preventDefault();
            e.stopPropagation();
            onKoniec();
          }
        }}
      />
      {blad ? <ul id={idBledu} className={css.uwagi}><TrescUwagi u={{ poziom: 'blad', tresc: blad }} /></ul> : null}
    </>
  );
}

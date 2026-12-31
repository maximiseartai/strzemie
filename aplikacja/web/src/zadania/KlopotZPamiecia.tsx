import { CloudOff } from 'lucide-react';
import { BRAK } from '../api/zapis.ts';
import { najwazniejszyKlopot, useStanPamieci, type Klopot } from './pamiec.ts';
import css from './zadania.module.css';

export const KLOPOT_STUDENTA: Record<Klopot, string> = {
  miejsce: `${BRAK.miejsce} Zanim zamkniesz okno, przepisz swoje liczby.`,
  pamiec: `${BRAK.pamiec} Zanim zamkniesz okno, przepisz swoje liczby.`,
  odczyt: 'Nie udało się odczytać Twoich liczb. Odśwież okno i otwórz zadanie jeszcze raz.',
};

export const KLOPOT_PROWADZACEGO: Record<Klopot, string> = {
  miejsce: `${BRAK.miejsce} Zapisz zadanie do pliku.`,
  pamiec: `${BRAK.pamiec} Zapisz zadanie do pliku.`,
  odczyt: 'Nie udało się odczytać zapisanych zadań. Odśwież okno.',
};

export const KLOPOT_LISTY: Record<Klopot, string> = {
  miejsce: `${BRAK.miejsce} Usuń zadania, których już nie potrzebujesz.`,
  pamiec: BRAK.pamiec,
  odczyt: KLOPOT_PROWADZACEGO.odczyt,
};

export function KlopotZPamiecia({ slowa }: { readonly slowa: Record<Klopot, string> }) {
  const klopot = useStanPamieci(najwazniejszyKlopot);

  return klopot === null ? null : <div className={css.uwaga} role="alert"><p><CloudOff size={16} aria-hidden />{slowa[klopot]}</p></div>;
}

/** Droga do stopy: z ekranu startowego, ze słupa i ze stropu, a także powrót tam, skąd ktoś przyszedł. */
import type { Uklad } from '@strzemie/uklady';
import { nowaKonstrukcja, zapisz } from '../api/zapis.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import type { SilyZeSlupa } from '../stan/na-stope.ts';
import { otworzUklad, useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { policzona, stopaPodSlup } from './model.ts';
import { odNowa, stanStopy } from './stan.ts';

const NA_BRYLE = { strona: 'belka', widok: '3d', panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null, sprawdzenie: null } as const;

/** Otwiera stopę, która jest elementem `stopa` w układzie. `powrot` = nazwa i droga powrotu, brak = stopa jest samodzielnym dokumentem. */
export function otworzStope(uklad: Uklad, powrot?: { nazwa: string; wroc: (uklad: Uklad) => void }): void {
  otworzUklad(uklad);
  odNowa({ powrot: powrot ? { nazwa: powrot.nazwa, sesja: useUklad.getState().sesja, wroc: () => powrot.wroc(useUklad.getState().uklad ?? uklad) } : null });
  useWidok.setState(NA_BRYLE);
}

export async function otworzZeSlupa({ nazwa, slup, beton, zestawy, uwaga, wroc }: SilyZeSlupa): Promise<void> {
  const gotowa = stopaPodSlup({ nazwa, slup, beton, zestawy, uwaga });
  await nowaKonstrukcja(gotowa);
  // Takiej stopy nie da się odtworzyć bez słupa, więc trafia na listę od razu, a nie po pierwszej zmianie.
  useUklad.setState({ zapisany: null });
  odNowa({ powrot: { nazwa, sesja: useUklad.getState().sesja, wroc } });
  useWidok.setState(NA_BRYLE);
  const r = policzona(gotowa);
  if (!r.ok) powiadom({ tytul: 'Stopy nie da się jeszcze policzyć', opis: r.uwagi[0]!.tresc });
}

export async function wroc(): Promise<void> {
  const { powrot } = stanStopy();
  if (!powrot) return;
  // Powrót podmienia dokument, a ostatnia zmiana czeka jeszcze na zapis.
  await zapisz();
  odNowa();
  useWidok.setState(NA_BRYLE);
  powrot.wroc();
}

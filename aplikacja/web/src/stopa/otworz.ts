/** Droga do stopy ze słupa i powrót tam, skąd ktoś przyszedł. Stopę ze stropu otwiera `teczka/otworz.ts`, bo należy do niego. */
import { nowaKonstrukcja, zapisz } from '../api/zapis.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import type { SilyZeSlupa } from '../stan/na-stope.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { policzona, stopaPodSlup } from '@strzemie/edycja/stopa';
import { odNowa, stanStopy } from './stan.ts';

const NA_BRYLE = { strona: 'belka', widok: '3d', panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null, sprawdzenie: null } as const;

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

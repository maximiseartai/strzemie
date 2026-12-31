import type { Uwaga } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import type { Uklad } from '@strzemie/uklady';
import { sprawdzSily, wczytajSaf, wczytajStr, type UkladZPliku } from '@strzemie/wymiana';
import { nowaKonstrukcja } from '../api/zapis.ts';
import { uporzadkuj } from '@strzemie/edycja/uklad';
import { nazwijLiterami } from '@strzemie/edycja/zaczatki';

export interface RamaZPliku {
  nazwa: string;
  uklad: Uklad;
  uwagi: Uwaga[];
}

export type OdczytRamy = { ok: true; rama: RamaZPliku } | { ok: false; powod: string };

const ZGODNE = 0.01;

const NA_PROCENTY = 100;

const bezRozszerzenia = (nazwa: string): string => nazwa.replace(/\.(?:str|xlsx)$/i, '');

function oSilach({ uklad, sily, czesci }: UkladZPliku): Uwaga[] {
  if (sily.length === 0) return [];
  const zgodnosc = sprawdzSily(uklad, sily, czesci);

  if (!zgodnosc) return [{ poziom: 'ostrzezenie', pole: '', tresc: 'Sił z pliku nie da się porównać, bo wczytana konstrukcja nie stoi.' }];
  const najwieksza = Math.max(...zgodnosc.map((z) => z.roznica));

  return [najwieksza <= ZGODNE
    ? { poziom: 'informacja', pole: '', tresc: 'Siły zapisane w pliku zgadzają się z naszymi.' }
    : { poziom: 'ostrzezenie', pole: '', tresc: `Siły zapisane w pliku różnią się od naszych najwyżej o ${zapisKrotko(najwieksza * NA_PROCENTY, 1)}%. Najpewniej tamten program ma w tym modelu coś, czego nie wczytaliśmy.` }];
}

export const gotowaRama = (uklad: Uklad, nazwa: string): Uklad => ({ ...uporzadkuj(nazwijLiterami(uklad)), nazwa });

export async function ramaZPliku(plik: File): Promise<OdczytRamy> {
  const bajty = new Uint8Array(await plik.arrayBuffer());
  const nazwa = bezRozszerzenia(plik.name);
  const w = /\.xlsx$/i.test(plik.name) ? await wczytajSaf(bajty) : wczytajStr(bajty, nazwa);

  if (!w.ok) return { ok: false, powod: w.uwagi.map((u) => u.tresc).join(' ') };

  return { ok: true, rama: { nazwa, uklad: gotowaRama(w.wartosc.uklad, nazwa), uwagi: [...oSilach(w.wartosc), ...w.uwagi] } };
}

export const otworzRame = ({ uklad }: RamaZPliku): Promise<void> => nowaKonstrukcja(uklad);

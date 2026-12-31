import type { Tresc } from '@strzemie/dokumenty';
import { cel, type Cel } from './cel.ts';
import { wczytanaTresc } from './czytnik.ts';
import { oknoWersji, KOMUNIKATY, zWersja, type Migawka, type Odpowiedz, type Zlecajacy } from './okno.ts';
import { BladNarzedzia, type OknoOdczytu } from './typ.ts';
import { cudze, idy, zdanie } from './zdanie.ts';

export type Otwarty = Omit<Migawka, 'tresc'> & { tresc: Tresc; cel: Cel };

export async function czytaj({ okno, kto, przerwij }: Zlecajacy & { okno: OknoOdczytu }, { element, wersja, idOkna }: { element?: string | undefined; wersja?: string | undefined; idOkna?: string | undefined } = {}): Promise<Otwarty> {
  if (wersja !== undefined && !zWersja.safeParse(wersja).success) throw new BladNarzedzia(zdanie`${cudze(wersja)} nie jest wersją. Weź ją z ostatniego wyniku stan albo zmien.`);
  const id = wersja === undefined ? idOkna : oknoWersji(wersja);
  const m = await okno.wykonaj({ co: 'migawka', ...(id !== undefined && { okno: id }) }, { kto, przerwij });

  if (m.stan === 'brakOkna') throw new BladNarzedzia(KOMUNIKATY.brakOkna(m.adres));

  if (m.stan === 'odmowa') throw new BladNarzedzia(m.powod);

  if (m.stan !== 'migawka') throw new BladNarzedzia(KOMUNIKATY.nieOdpowiada);

  if (id !== undefined && oknoWersji(m.wersja) !== id) throw new BladNarzedzia(KOMUNIKATY.nieMaTegoOkna);
  const tresc = wczytanaTresc(m.tresc).tresc;

  return { ...m, tresc, cel: cel(tresc, element) };
}

export const ZMIENIL_TUZ_PO = 'Użytkownik zmienił dokument tuż po tym, więc werdykt obejmuje też jego zmianę. Zanim coś zmienisz, wywołaj stan.';

export function zrobione(o: Odpowiedz): string {
  switch (o.stan) {
    case 'zrobiono':
    case 'ekran': return o.wersja;
    case 'konflikt': throw new BladNarzedzia(zdanie`Nic nie zmieniono. Dokument ma już wersję ${idy([o.wersja])}, bo ${o.zmieniono}. Wywołaj stan i zdecyduj, czy zmiana nadal ma sens.`);
    case 'zajete': throw new BladNarzedzia(KOMUNIKATY.zajete);
    case 'nic': throw new BladNarzedzia(zdanie`Nic się nie zmieniło: dokument jest już taki albo nie ma czego cofnąć.`);
    case 'odmowa': throw new BladNarzedzia(o.powod);
    case 'brakOkna': throw new BladNarzedzia(KOMUNIKATY.brakOkna(o.adres));
    case 'migawka':
    case 'zapisane': throw new BladNarzedzia(KOMUNIKATY.nieOdpowiada);
    default: return o satisfies never;
  }
}

export function zSkadZmiany({ bezOkna, ekran }: Pick<Migawka, 'bezOkna' | 'ekran'>): string {
  if (!bezOkna) return ekran.widoczne ? 'w oknie Strzemienia' : 'w oknie Strzemienia, które jest teraz w tle';
  const pamiec = 'więc liczę w pamięci i niczego nie widać na ekranie. Projekt oddasz linkiem przez oddaj';

  return bezOkna.adres ? `bez okna: Strzemię działa, ale nikt go nie otworzył, ${pamiec}. Gdy użytkownik otworzy ${bezOkna.adres}, następne wywołanie pokaże tam ten projekt` : `bez okna: Strzemię nie jest uruchomione, ${pamiec}`;
}

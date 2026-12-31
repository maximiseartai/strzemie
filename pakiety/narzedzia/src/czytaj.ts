import type { Tresc } from '@strzemie/dokumenty';
import { zachowajWspolne } from '@strzemie/edycja/slad';
import { cel, type Cel } from './cel.ts';
import { trescZOkna } from './czytnik.ts';
import { czemuPusto } from './pusty.ts';
import { oknoWersji, KOMUNIKATY, zWersja, type Migawka, type Odpowiedz, type Zlecajacy } from './okno.ts';
import { BladNarzedzia, type OknoOdczytu } from './typ.ts';
import { cudze, idy, zdanie } from './zdanie.ts';

export type Otwarty = Omit<Migawka, 'tresc'> & { tresc: Tresc; cel: Cel };

interface CoCzytac {
  readonly element?: string | undefined;
  readonly wersja?: string | undefined;
  readonly idOkna?: string | undefined;
  readonly takzeBelkaStartowa?: true;
  readonly takzePusty?: true;
}

let ostatnioCzytana: Tresc | null = null;

function zeWspolnymiCzesciami(nowa: Tresc): Tresc {
  ostatnioCzytana = ostatnioCzytana ? zachowajWspolne(ostatnioCzytana, nowa) : nowa;

  return ostatnioCzytana;
}

export async function czytaj({ okno, kto, przerwij }: Zlecajacy & { okno: OknoOdczytu }, { element, wersja, idOkna, takzeBelkaStartowa, takzePusty }: CoCzytac = {}): Promise<Otwarty> {
  if (wersja !== undefined && !zWersja.safeParse(wersja).success) throw new BladNarzedzia(zdanie`${cudze(wersja)} nie jest wersją. Weź ją z ostatniego wyniku stan albo zmien.`);
  const id = wersja === undefined ? idOkna : oknoWersji(wersja);
  const m = await okno.wykonaj({ co: 'migawka', ...(id !== undefined && { okno: id }) }, { kto, przerwij });

  if (m.stan === 'brakOkna') throw new BladNarzedzia(KOMUNIKATY.brakOkna(m.adres));

  if (m.stan === 'odmowa') throw new BladNarzedzia(m.powod);

  if (m.stan !== 'migawka') throw new BladNarzedzia(KOMUNIKATY.nieOdpowiada);

  if (id !== undefined && oknoWersji(m.wersja) !== id) throw new BladNarzedzia(KOMUNIKATY.nieMaTegoOkna);

  if (m.bezOkna?.nietkniete && !takzeBelkaStartowa) throw new BladNarzedzia(KOMUNIKATY.nicNieOtwarto(m.bezOkna.adres));
  const tresc = zeWspolnymiCzesciami(trescZOkna(m.tresc));
  const pusto = czemuPusto(tresc);

  if (pusto && !takzePusty) throw new BladNarzedzia(pusto);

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

  if (bezOkna.nietkniete) return `bez okna: ${KOMUNIKATY.nicNieOtwarto(bezOkna.adres)} To, co widać niżej, to belka startowa programu, a nie praca użytkownika.`;
  const pamiec = 'więc liczę w pamięci i niczego nie widać na ekranie. Projekt oddasz linkiem przez oddaj';

  return bezOkna.adres ? `bez okna: Strzemię działa, ale nikt go nie otworzył, ${pamiec}. Gdy użytkownik otworzy ${bezOkna.adres}, następne wywołanie pokaże tam ten projekt` : `bez okna: Strzemię nie jest uruchomione, ${pamiec}`;
}

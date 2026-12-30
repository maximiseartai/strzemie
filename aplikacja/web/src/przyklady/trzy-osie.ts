/**
 * Gotowe belki, które zginają się też w bok. Trzecia taka, pod suwnicę, jest w `PRZYKLADY`. Wartości obciążeń są z research/17, rozdział 3:
 * wiatr 0,7 kN/m² razy 1,1 na pas elewacji wysoki na 3 m i dach nachylony o 15°.
 */
import { nowyProjekt, type Obciazenie, type Projekt, type Przyklad } from '@strzemie/silnik';

const liniowe = (id: string, nazwa: string, dzialanie: Obciazenie['dzialanie'], q: number, L: number, z: Partial<Extract<Obciazenie, { rodzaj: 'liniowe' }>> = {}): Obciazenie =>
  ({ id, nazwa, dzialanie, rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0, ...z });

const wzor = nowyProjekt();

const krawedziowa: Projekt = {
  ...wzor,
  nazwa: 'Belka krawędziowa z wiatrem',
  obciazenia: [
    liniowe('G', 'Strop i elewacja', 'G', 10, 6), liniowe('Q', 'Użytkowe', 'A', 5, 6),
    liniowe('W', 'Wiatr na elewację', 'wiatr', 2.3, 6, { kat: 90, obustronne: true }),
  ],
};

const naDachu: Projekt = {
  ...wzor,
  nazwa: 'Belka na spadku dachu',
  belka: { ...wzor.belka, dlugosc: 5, podpory: wzor.belka.podpory.map((p, i) => ({ ...p, x: i * 5 })), obrot: 15, przyrostGraniczny: null },
  przekroj: { ksztalt: 'prostokat', b: 200, h: 350 },
  zbrojenie: {
    ...wzor.zbrojenie,
    prety: [
      { id: 'dol-1', polozenie: 'dol', warstwa: 1, liczba: 3, srednica: 16, odX: 0, doX: 5 },
      { id: 'gora-1', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 12, odX: 0, doX: 5 },
    ],
    strzemiona: [{ id: 's-1', odX: 0, doX: 5, srednica: 8, ramiona: 2, rozstaw: 200 }],
  },
  obciazenia: [liniowe('G', 'Pokrycie dachu', 'G', 2, 5), liniowe('S', 'Śnieg', 'snieg', 3, 5)],
};

export const PRZYKLADY_TRZY_OSIE: readonly Przyklad[] = [
  { id: 'O1', opis: '', pokazuje: 'Wiatr zgina belkę w bok, na zmianę w obie strony. Moment jest mały, ale belka jest w tę stronę słabsza.', uwagi: [], projekt: krawedziowa },
  { id: 'O2', opis: '', pokazuje: 'Śnieg i pokrycie działają prosto w dół, a belka jest przechylona, więc zgina się też w stronę okapu.', uwagi: [], projekt: naDachu },
];

/** Zmiany w teczce, które robi się na rysunku: połączenie strzałką reakcji, nowy element i usuwanie. Czyste funkcje. */
import { nowaPlyta, nowyProjekt } from '@strzemie/silnik';
import { nazwaElementu, policzSily, type Element, type Polaczenie, type Slup, type Stopa, type Teczka } from '@strzemie/strop';
import type { SztukaNaEkranie } from './stan.ts';

/** Kto na kim może się oprzeć. To samo sprawdza `pakiety/strop`, tutaj decyduje o tym, co się podświetla. */
const NA_CZYM: Record<Element['rodzaj'], readonly Element['rodzaj'][]> = { plyta: ['belka'], belka: ['belka', 'slup'], slup: ['belka', 'stopa'], stopa: [] };
export const przyjmie = (dawca: Element, odbiorca: Element): boolean => NA_CZYM[dawca.rodzaj].includes(odbiorca.rodzaj);

const teSame = (a: { element: string; nr?: number | undefined }, b: SztukaNaEkranie): boolean => a.element === b.element && (a.nr ?? 0) === b.nr;
const sztuka = ({ element, nr }: SztukaNaEkranie) => (nr > 0 ? { element, nr } : { element });

/** Podpora opiera się teraz tutaj, a poprzednie połączenie znika. null = elementy obciążałyby się w kółko. */
export function polacz(t: Teczka, z: SztukaNaEkranie & { podpora: string }, cel: SztukaNaEkranie & { x?: number }): Teczka | null {
  const zostaja = t.polaczenia.filter((p) => !(teSame(p.z, z) && p.z.podpora === z.podpora));
  const zajete = new Set(zostaja.map((p) => p.id));
  let i = 1;
  while (zajete.has(`r-${i}`)) i++;
  const nowe: Polaczenie = { id: `r-${i}`, z: { ...sztuka(z), podpora: z.podpora }, do: { ...sztuka(cel), ...(cel.x !== undefined && { x: cel.x }) } };
  const po = { ...t, polaczenia: [...zostaja, nowe] };
  return policzSily(po).ok ? po : null;
}

export const odlacz = (t: Teczka, id: string): Teczka => ({ ...t, polaczenia: t.polaczenia.filter((p) => p.id !== id) });

/** Rozcina pętlę tam, gdzie ostatni jej element obciąża pierwszy. */
export const rozlaczPetle = (t: Teczka, petla: readonly string[]): Teczka => ({ ...t, polaczenia: t.polaczenia.filter((p) => !(p.z.element === petla.at(-1) && p.do.element === petla[0])) });

export const usunElement = (t: Teczka, id: string): Teczka =>
  ({ ...t, elementy: t.elementy.filter((e) => e.id !== id), polaczenia: t.polaczenia.filter((p) => p.z.element !== id && p.do.element !== id) });

export type NowyElement = 'plyta' | 'zebro' | 'podciag' | 'slup' | 'stopa';
export const NAZWA_NOWEGO: Record<NowyElement, string> = { plyta: 'Płyta', zebro: 'Żebro', podciag: 'Podciąg', slup: 'Słup', stopa: 'Stopa' };

/** Nowy element stoi obok stropu i na nic nie działa, dopóki ktoś nie połączy go strzałką reakcji. */
export function dodajElement(t: Teczka, co: NowyElement): { t: Teczka; id: string } {
  const ids = new Set(t.elementy.map((e) => e.id));
  let id: string = co;
  for (let i = 2; ids.has(id); i++) id = `${co}-${i}`;
  const nazwy = new Set(t.elementy.map(nazwaElementu));
  let nazwa = NAZWA_NOWEGO[co];
  for (let i = 2; nazwy.has(nazwa); i++) nazwa = `${NAZWA_NOWEGO[co]} ${String.fromCharCode(64 + i)}`;
  return { t: { ...t, elementy: [...t.elementy, zbuduj(co, id, nazwa)] }, id };
}

function zbuduj(co: NowyElement, id: string, nazwa: string): Element {
  const p = nowyProjekt();
  const { parametry } = p;
  switch (co) {
    case 'plyta': return { id, rodzaj: 'plyta', plyta: { ...nowaPlyta(), nazwa } };
    // Sam element, bez obciążeń: te przyjdą z góry albo wpisze je ten, kto go otworzy.
    case 'zebro': return { id, rodzaj: 'belka', projekt: { ...p, nazwa, obciazenia: [] } };
    case 'podciag': return { id, rodzaj: 'belka', projekt: { ...p, nazwa, obciazenia: [], przekroj: { ksztalt: 'prostokat', b: 300, h: 600 } } };
    case 'slup': return { id, rodzaj: 'slup', slup: { nazwa, przekroj: { ksztalt: 'prostokat', b: 300, h: 300 }, wysokosc: 4, ciezar: 25, podstawa: 'utwierdzenie', obciazenia: [], parametry } satisfies Slup };
    case 'stopa': return { id, rodzaj: 'stopa', stopa: { nazwa, B: 1.5, L: 1.5, wysokosc: 0.4, ciezar: 25, parametry } satisfies Stopa };
    default: return co satisfies never;
  }
}

/** Pręty dobrane w tle trafiają do stropu, który przez ten czas mógł się zmienić. Zmiana zostaje, a pręty dostaje tylko ten element, który nadal jest tym samym elementem. */
export function wezZbrojenie(t: Teczka, zazbrojona: Teczka): Teczka {
  return {
    ...t, elementy: t.elementy.map((e): Element => {
      const z = zazbrojona.elementy.find((q) => q.id === e.id);
      if (e.rodzaj === 'plyta' && z?.rodzaj === 'plyta' && z.plyta.belka.dlugosc === e.plyta.belka.dlugosc) return { ...e, plyta: { ...e.plyta, zbrojenie: z.plyta.zbrojenie } };
      if (e.rodzaj === 'belka' && z?.rodzaj === 'belka' && z.projekt.belka.dlugosc === e.projekt.belka.dlugosc) return { ...e, projekt: { ...e.projekt, zbrojenie: z.projekt.zbrojenie } };
      return e;
    }),
  };
}

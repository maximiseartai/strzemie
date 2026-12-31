/** Słowa o stropie: nazwy elementów i sztuk, zapis sił na styku i części do porównania dwóch wersji. */
import { ileSztuk, nazwaElementu, skrajneStyku, type Element, type Skladniki, type SkrajneStyku, type Teczka } from '@strzemie/strop';
import type { Cecha } from '../api/Konflikt.tsx';
import { jednostka, liczba, zJednostka } from '../format.ts';
import { ZnakBelki, ZnakPlyty, ZnakSlupa, ZnakStopy, type Znak } from '../ui/znaki.tsx';

export const ZNAK_ELEMENTU: Record<Element['rodzaj'], Znak> = { plyta: ZnakPlyty, belka: ZnakBelki, slup: ZnakSlupa, stopa: ZnakStopy };

export const element = (t: Teczka, id: string): Element | undefined => t.elementy.find((e) => e.id === id);

/** „Żebro 3”, a gdy takie jest tylko jedno, samo „Żebro”. */
export function nazwaSztuki(t: Teczka, id: string, nr = 0): string {
  const e = element(t, id);
  return !e ? id : ileSztuk(e) > 1 ? `${nazwaElementu(e)} ${nr + 1}` : nazwaElementu(e);
}

export interface SilaSlowami {
  stale: number;
  zmienne: number;
  tekst: string;
}
/** „82,8 + 133,9 kN”: stałe i zmienne, tak jak przepisuje się je do następnego elementu. */
export function silaStyku(s: SkrajneStyku, w: 'kN' | 'kN/m'): SilaSlowami {
  const zmienne = s.zmienne.reduce((a, q) => a + q.max, 0);
  const co = w === 'kN' ? 'sila' : 'liniowe';
  return { stale: s.stale, zmienne, tekst: s.zmienne.length === 0 ? zJednostka(s.stale, co) : `${liczba(s.stale, co)} + ${liczba(zmienne, co)}\u202f${jednostka(co)}` };
}
export const silaSkladnikow = (s: Skladniki, w: 'kN' | 'kN/m'): SilaSlowami => silaStyku(skrajneStyku(s), w);

/** „+6%”. Pusty, gdy nie widać różnicy. */
export function oIle(teraz: number, przedtem: number): string {
  const r = przedtem === 0 ? 0 : teraz / przedtem - 1;
  if (Math.abs(r) < 0.005) return '';
  return `${r > 0 ? '+' : '\u2212'}${liczba(Math.abs(r) * 100, 'procent')}%`;
}

const slownie = (lista: readonly string[]): string => lista.join(', ') || 'brak';

export const CZESCI_STROPU: readonly Cecha<Teczka>[] = [
  { nazwa: 'Nazwa', wartosc: (t) => t.nazwa, opis: (t) => t.nazwa },
  { nazwa: 'Elementy', wartosc: (t) => t.elementy, opis: (t) => slownie(t.elementy.map((e) => `${nazwaElementu(e)}${ileSztuk(e) > 1 ? ` × ${ileSztuk(e)}` : ''}`)) },
  { nazwa: 'Połączenia', wartosc: (t) => t.polaczenia, opis: (t) => String(t.polaczenia.length) },
  { nazwa: 'Przekazywanie sił', wartosc: (t) => t.ustawienia, opis: (t) => `${t.ustawienia.droga === 'pasmo' ? 'z pasma' : 'reakcja'}, ${t.ustawienia.skladanie === 'uklad' ? 'jeden układ' : 'jak na zajęciach'}${t.ustawienia.odpornosc === undefined ? '' : `, REI ${t.ustawienia.odpornosc}`}` },
];

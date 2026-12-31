/** Chwila pożaru, na którą użytkownik patrzy. Nie wpływa na obliczenia i nie jest zapisywana w projekcie. */
import { create } from 'zustand';
import { CZAS_MAX, KROK_KLATKI, type AnalizaPozarowa, type Model, type Projekt, type Tablica } from '@strzemie/silnik';
import { useAnaliza } from '../stan/analiza.ts';
import { useWidok } from '../stan/widok.ts';
import { wymagane } from '@strzemie/silnik/krotki';

/** Minuta wybrana suwakiem. null = nikt go jeszcze nie ruszył. */
export const useSuwak = create<{ minuta: number | null }>(() => ({ minuta: null }));

/** Wymagany czas, a bez wymagania chwila, w której nośność się kończy. Od niej zaczyna suwak. */
export const poczatkowaMinuta = ({ pozar }: Projekt, { czas }: AnalizaPozarowa): number =>
  pozar?.wymagana ?? Math.min(CZAS_MAX, Math.floor(czas / KROK_KLATKI) * KROK_KLATKI);

/** Wartość z tablicy, w której silnik zapisał co piątą minutę. Pomiędzy idziemy po prostej, tak jak silnik, gdy szuka chwili wyczerpania. */
export function wChwili(t: Tablica, minuta: number): number {
  const k = Math.min(Math.floor(minuta / KROK_KLATKI), t.length - 2);
  const u = minuta / KROK_KLATKI - k;
  return u === 0 ? wymagane(t[k], 'wartość') : wymagane(t[k], 'wartość') + u * (wymagane(t[k + 1], 'wartość') - wymagane(t[k], 'wartość'));
}

/** Ile razy większe obciążenie z pożaru belka by przeniosła w danej minucie. Decyduje najsłabsza postać. */
export const nosnoscWChwili = ({ przebieg }: Pick<AnalizaPozarowa, 'przebieg'>, minuta: number): number =>
  Math.min(...Object.values(przebieg).map((p) => (p ? wChwili(p.mnoznik, minuta) : Infinity)));

/** Pożar, który widać teraz na przekroju i na bryle. null = widać naprężenia albo prawy pasek jest schowany. */
export function useOgien(): AnalizaPozarowa | null {
  const wynik = useAnaliza();
  const widac = useWidok((s) => s.panel !== null && s.mapa === 'temperatura');
  return widac && wynik.ok ? wynik.analiza.pozar : null;
}

/** Tyle wysokości belki zostaje na obrazie przed cięciem i za nim. */
const OD_KONCA = 1.5;

/**
 * Gdzie przeciąć belkę: tam, gdzie pożar szkodzi jej najbardziej, ale nie na samym końcu, bo nic by z niej nie zostało.
 * Temperatura jest na całej długości ta sama.
 */
export function miejsceCiecia({ projekt: { belka: { dlugosc } }, geometria }: Model, x: number): number {
  const margines = Math.min((OD_KONCA * geometria.h) / 1000, dlugosc / 2);
  return Math.round(Math.min(Math.max(x, margines), dlugosc - margines) * 100) / 100;
}

/** Przecina belkę i pokazuje temperaturę w środku, od wymaganej minuty. Suwak mógł zostać po innej belce. */
export function pokazOgien(model: Model, { x }: Pick<AnalizaPozarowa, 'x'>): void {
  useSuwak.setState({ minuta: null });
  useWidok.setState((s) => ({
    strona: 'belka', widok: '3d', panel: 'przekroj', mapa: 'temperatura', ciecie: true, x: null, xPrzypiety: miejsceCiecia(model, x),
    otwarte: s.otwarte,
  }));
}

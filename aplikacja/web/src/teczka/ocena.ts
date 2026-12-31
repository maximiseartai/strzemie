import { czyPozar, type Sprawdzenie } from '@strzemie/silnik';
import { sprawdzElement, type Sily, type SkrotWyniku, type Teczka, type WynikElementu } from '@strzemie/strop';
import type { Ocena } from './sprawdzanie.ts';

function sprawdzenia({ wersje, miarodajny }: WynikElementu): readonly Sprawdzenie[] {
  const wynik = wersje[miarodajny]?.wynik;

  if (!wynik?.ok) return [];

  return 'analiza' in wynik ? wynik.analiza.sprawdzenia : wynik.wynik.sprawdzenia;
}

export function ocen({ teczka, sily }: { readonly teczka: Teczka; readonly sily: Sily }, id: string): Ocena | null {
  const w = sprawdzElement(teczka, sily, id);

  if (!w) return null;
  const wersje = w.wersje.map(({ nry, wytezenie, decyduje, naGranicy, blad }) => ({ nry, wytezenie, decyduje, naGranicy, ...(blad && { blad }) }));
  const skrot: SkrotWyniku = { rodzaj: w.rodzaj, wejscie: w.wejscie, miarodajny: w.miarodajny, wersje };
  const wszystkie = sprawdzenia(w);

  return { skrot, sprawdzenia: wszystkie.filter((s) => s.status === 'przekroczone'), pytania: wszystkie.filter((s) => czyPozar(s.id) && s.przyjete !== undefined) };
}


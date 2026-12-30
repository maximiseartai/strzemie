/** Podsumowanie całej belki jednym zdaniem. */
import type { Analiza, RodzajWytezenia, Sprawdzenie } from '@strzemie/silnik';
import { NAZWA_STANU, liczba, stanWykorzystania, wykorzystanie, zJednostka, type StanWykorzystania } from '../format.ts';
import type { WielkoscWykresu } from '../stan/widok.ts';

const PRZYCZYNA: Record<RodzajWytezenia, string> = {
  zginanie: 'zginanie',
  scinanie: 'ścinanie',
  skrecanie: 'skręcanie',
  scinanieISkrecanie: 'ścinanie ze skręcaniem',
  rysa: 'szerokość rysy',
  ugiecie: 'ugięcie',
};

export interface Werdykt {
  stan: StanWykorzystania;
  tytul: string;
  /** Pełne zdanie do dymku i czytnika ekranu. */
  zdanie: string;
  /** Sprawdzenie, o którym mowa, i jego miejsce. */
  id: string | null;
  x: number | null;
}

const zMalej = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

const zapasSlowami = (m: number): string => (m >= 3 ? `${liczba(m, 'wymiar')}-krotny zapas` : `zapas ${wykorzystanie(Math.max(m - 1, 0))}`);

export function werdykt({ sprawdzenia, zapas }: Pick<Analiza, 'sprawdzenia' | 'zapas'>): Werdykt {
  const zle = sprawdzenia.filter((s) => s.status === 'przekroczone').sort((a, b) => b.wytezenie - a.wytezenie);
  const maZapas = Number.isFinite(zapas.mnoznik);
  const zapasZdanie = maZapas
    ? `Nośność wyczerpie się przy ${liczba(zapas.mnoznik, 'bezwymiarowa')} × obciążenia obliczeniowe: ${PRZYCZYNA[zapas.przyczyna]} w x = ${zJednostka(zapas.x, 'polozenie')}.`
    : 'Obecne obciążenia nie wyczerpią nośności, nawet zwielokrotnione.';
  const [najgorsze] = zle;
  if (najgorsze) {
    return {
      stan: 'zle',
      tytul: `Przekroczone: ${zMalej(najgorsze.nazwa)}`,
      zdanie: `Przekroczone: ${zle.map((s) => zMalej(s.nazwa)).join(', ')}. ${zapasZdanie}`,
      id: najgorsze.id,
      x: najgorsze.x,
    };
  }
  const stan = sprawdzenia.some((s) => s.status === 'blisko') ? 'blisko' : 'ok';
  return {
    stan,
    tytul: maZapas ? `${NAZWA_STANU[stan]}, ${zapasSlowami(zapas.mnoznik)}` : 'Bez obciążenia',
    zdanie: `Belka spełnia warunki. ${zapasZdanie}`,
    id: sprawdzenia.find((s) => s.id === zapas.przyczyna)?.id ?? null,
    x: maZapas ? zapas.x : null,
  };
}

/** Pasek pokazuje siedem pytań o belkę. Gdy na jedno odpowiada kilka sprawdzeń, na kafelku stoi najgorsze z nich. */
const KAFELKI: readonly { nazwa: string; pasuje: RegExp }[] = [
  { nazwa: 'Zginanie', pasuje: /^zginanie$/ },
  { nazwa: 'Ścinanie', pasuje: /^scinanie$/ },
  { nazwa: 'Skręcanie', pasuje: /^skrecanie$/ },
  { nazwa: 'Ścinanie i skręcanie', pasuje: /^scinanieISkrecanie$/ },
  { nazwa: 'Naprężenia', pasuje: /^sgu-(beton|stal)/ },
  { nazwa: 'Rysy', pasuje: /^sgu-rysa/ },
  { nazwa: 'Ugięcie', pasuje: /^sgu-ugiecie/ },
];

export function sprawdzeniaKafelkow(sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] {
  const waga = (s: Sprawdzenie) => (s.status === 'nieDotyczy' || Number.isNaN(s.wytezenie) ? -1 : s.wytezenie);
  return KAFELKI.flatMap(({ nazwa, pasuje }) => {
    const pasujace = sprawdzenia.filter((s) => pasuje.test(s.id));
    return pasujace.length === 0 ? [] : [{ ...pasujace.reduce((a, b) => (waga(b) > waga(a) ? b : a)), nazwa }];
  });
}

export const dotyczySkrecania = (id: string): boolean => /skr[eę]c/i.test(id);

export function wykresSprawdzenia(id: string): WielkoscWykresu {
  if (dotyczySkrecania(id)) return 'T';
  if (/^[sś]cin/i.test(id)) return 'V';
  return /ugiecie|smuklosc/.test(id) ? 'ugiecie' : 'M';
}

export type StanKafelka = StanWykorzystania | 'brak';

/** Stan i słowo na kafelku. Kafelek skręcania zostaje także wtedy, gdy nic nie skręca belki. */
export function stanKafelka(s: Sprawdzenie, jestSkrecanie: boolean): { stan: StanKafelka; slowo: string } {
  if (dotyczySkrecania(s.id) && !jestSkrecanie) return { stan: 'brak', slowo: 'Brak skręcania' };
  if (s.status === 'nieDotyczy' || Number.isNaN(s.wytezenie)) return { stan: 'brak', slowo: 'Nie dotyczy' };
  const stan = s.status === 'przekroczone' ? 'zle' : s.status === 'blisko' ? 'blisko' : stanWykorzystania(s.wytezenie);
  return { stan, slowo: NAZWA_STANU[stan] };
}

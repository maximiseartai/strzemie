/** Jedna odpowiedź na pytanie, czy belka wytrzyma, i lista warunków, z których wynika. */
import type { Analiza, GrupaPretow, Projekt, Sprawdzenie, Tablica } from '@strzemie/silnik';
import { liczba, wykorzystanie, zJednostka } from '../format.ts';
import type { IdGrupy, Zaznaczenie } from '../stan/widok.ts';

export interface Odpowiedz {
  zdanie: string;
  /** Najważniejszy przekroczony warunek. null = wszystkie spełnione. */
  przekroczony: Sprawdzenie | null;
}

/** Najpierw to, od czego belka się zniszczy, potem użytkowanie, na końcu przepisy konstrukcyjne. */
const WAGA: Record<Sprawdzenie['grupa'], number> = { nosnosc: 2, uzytkowalnosc: 1, konstrukcja: 0 };

/** Belka, która się nie zniszczy, ale komuś będzie przeszkadzać. */
const ALE: readonly [RegExp, string][] = [
  [/^sgu-ugiecie/, 'za bardzo się ugnie'],
  [/^sgu-rysa/, 'rysy będą za szerokie'],
  [/^sgu-(beton|stal)/, 'naprężenia są za duże'],
];

const zapasSlowami = (m: number): string => (m >= 3 ? `${liczba(m, 'wymiar')}-krotny zapas` : `zapas ${wykorzystanie(Math.max(m - 1, 0))}`);

export function odpowiedz({ sprawdzenia, zapas }: Pick<Analiza, 'sprawdzenia' | 'zapas'>): Odpowiedz {
  const [przekroczony = null] = sprawdzenia
    .filter((s) => s.status === 'przekroczone')
    .sort((a, b) => WAGA[b.grupa] - WAGA[a.grupa] || b.wytezenie - a.wytezenie);
  if (przekroczony?.grupa === 'nosnosc') return { zdanie: 'Belka nie wytrzyma', przekroczony };
  if (przekroczony) {
    const ale = ALE.find(([id]) => id.test(przekroczony.id))?.[1] ?? 'nie spełnia normy';
    return { zdanie: `Belka wytrzyma, ale ${ale}`, przekroczony };
  }
  return { zdanie: Number.isFinite(zapas.mnoznik) ? `Belka wytrzyma, ${zapasSlowami(zapas.mnoznik)}` : 'Belka nie jest obciążona', przekroczony };
}

/** „Zginanie 202% w x = 2,55 m”. */
export const opisPrzekroczenia = (s: Sprawdzenie): string =>
  `${s.nazwa} ${wykorzystanie(s.wytezenie)}${s.x === null ? '' : ` w\u00a0x\u00a0=\u00a0${zJednostka(s.x, 'polozenie')}`}`;

// ---------------------------------------------------------------- co zmienić

export interface Zmiana {
  etykieta: string;
  grupa: IdGrupy;
  /** Konkretny element, jeśli taki jest. */
  element: Zaznaczenie | null;
}

/** Rzecz, którą trzeba zmienić, żeby warunek był spełniony. */
export function coZmienic(s: Sprawdzenie, projekt: Projekt, analiza: Pick<Analiza, 'x' | 'sgn'>): Zmiana {
  const { prety, strzemiona } = projekt.zbrojenie;
  if (/^(scinanie|skrecanie|scinanieISkrecanie|stopienStrzemion|rozstawStrzemion|rozstawRamion)$/.test(s.id)) {
    const x = s.x ?? 0;
    const strefa = strzemiona.find((q) => q.odX <= x && x <= q.doX);
    return { etykieta: strefa ? 'Zmień strzemiona' : 'Dodaj strzemiona', grupa: 'zbrojenie', element: strefa ? { rodzaj: 'strzemiona', id: strefa.id } : null };
  }
  if (/^sgu-(beton|ugiecie|smuklosc)|^polkaISrodnik$/.test(s.id)) return { etykieta: 'Zmień przekrój', grupa: 'przekroj', element: null };
  if (s.id === 'otulina') return { etykieta: 'Zmień otulinę', grupa: 'zbrojenie', element: null };
  const gora = s.id === 'sgu-as-min-gora' || (s.x !== null && rozciaganaGora(analiza, s.x));
  const strona = gora ? 'gora' : 'dol';
  const pole = (g: GrupaPretow) => g.liczba * g.srednica ** 2;
  const grupa = prety
    .filter((g) => g.polozenie === strona && (s.x === null || (g.odX <= s.x && s.x <= g.doX)))
    .reduce<GrupaPretow | null>((a, b) => (a && pole(a) >= pole(b) ? a : b), null);
  return {
    etykieta: `${grupa ? 'Zmień' : 'Dodaj'} pręty ${gora ? 'górne' : 'dolne'}`, grupa: 'zbrojenie',
    element: grupa ? { rodzaj: 'prety', id: grupa.id } : null,
  };
}

function rozciaganaGora({ x, sgn }: Pick<Analiza, 'x' | 'sgn'>, miejsce: number): boolean {
  const i = x.findIndex((v) => v >= miejsce - 1e-9);
  const w = (t: Tablica) => t[Math.max(i, 0)] ?? 0;
  return -w(sgn.Mmin) > w(sgn.Mmax);
}

// ---------------------------------------------------------------- lista warunków

/** Pytania o belkę. Gdy na jedno odpowiada kilka sprawdzeń, na liście stoi najgorsze z nich. */
const PYTANIA: readonly { nazwa: string; pasuje: RegExp }[] = [
  { nazwa: 'Zginanie', pasuje: /^zginanie$/ },
  { nazwa: 'Ścinanie', pasuje: /^scinanie$/ },
  { nazwa: 'Skręcanie', pasuje: /^skrecanie$/ },
  { nazwa: 'Ścinanie i skręcanie', pasuje: /^scinanieISkrecanie$/ },
  { nazwa: 'Naprężenia', pasuje: /^sgu-(beton|stal)/ },
  { nazwa: 'Rysy', pasuje: /^sgu-(rysa|as-min)/ },
  { nazwa: 'Ugięcie', pasuje: /^sgu-(ugiecie|smuklosc)/ },
];

/**
 * Warunki, które dotyczą tej belki. Lista powstaje z wyniku silnika: nowe sprawdzenie nośności lub użytkowania pojawia się
 * samo, pod własną nazwą. Przepisy konstrukcyjne są sprawą specjalisty, więc trafiają tu tylko przekroczone.
 */
export function warunkiBelki(sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] {
  const dotycza = sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && !Number.isNaN(s.wytezenie));
  const najgorszy = (lista: readonly Sprawdzenie[]) => lista.reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));
  const pytania = PYTANIA.flatMap(({ nazwa, pasuje }) => {
    const pasujace = dotycza.filter((s) => pasuje.test(s.id));
    return pasujace.length === 0 ? [] : [{ ...najgorszy(pasujace), nazwa }];
  });
  const pozostale = dotycza.filter((s) => !PYTANIA.some((q) => q.pasuje.test(s.id)) && (s.grupa !== 'konstrukcja' || s.status === 'przekroczone'));
  return [...pytania, ...pozostale];
}

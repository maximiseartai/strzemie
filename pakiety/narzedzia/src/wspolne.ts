import { jestLiczba, jestLista, jestPolami, type Json, type PolaJson } from '@strzemie/edycja/json';
import { decydujacy, naGranicyBezZapasu, type Krok, type Sprawdzenie, type Uwaga } from '@strzemie/silnik';
import { doCyfr, zapisKrotko } from '@strzemie/silnik/zapis';
import { z } from 'zod';
import { nazwaZrodla } from './norma.ts';

const SZUM = 1e-6;

const BEZ_GRANICY = 999_999;

const CYFRY = 4;

const CYFRY_DANYCH = 6;

export const zaokraglij = (v: number): number => (Number.isFinite(v) ? (Math.abs(v) < SZUM ? 0 : doCyfr(v, CYFRY)) : v > 0 ? BEZ_GRANICY : -BEZ_GRANICY);

const MIEJSCA_W_TEKSCIE = 3;

export const wTekscie = (v: number): string => zapisKrotko(v, MIEJSCA_W_TEKSCIE);

export const zaokraglijPola = (pola: PolaJson): PolaJson => Object.fromEntries(Object.entries(pola).flatMap(([k, w]) => (w === undefined ? [] : [[k, zaokraglijWszystko(w)]])));

export function zaokraglijWszystko(v: Json): Json {
  if (jestLiczba(v)) return Number.isInteger(v) ? v : doCyfr(v, CYFRY_DANYCH);

  if (jestLista(v)) return v.map(zaokraglijWszystko);

  return jestPolami(v) ? zaokraglijPola(v) : v;
}

export const zZmierzona = z.number().brand<'silnik'>();

export type Zmierzona = z.output<typeof zZmierzona>;

export const zmierzona = (v: number): Zmierzona => zZmierzona.parse(zaokraglij(v));

export const zDaneDokumentu = z.record(z.string(), z.unknown()).brand<'dokument'>();

export type DaneDokumentu = z.output<typeof zDaneDokumentu>;

export const zDokumentu = (dane: PolaJson): DaneDokumentu => zDaneDokumentu.parse(zaokraglijPola(dane));

export const zWarunek = z.object({
  zrodlo: z.string().min(1).describe('id warunku do policz o: kroki'),
  nazwa: z.string(),
  wartosc: zZmierzona,
  granica: zZmierzona,
  jednostka: z.string(),
  wytezenie: zZmierzona.describe('1 = granica'),
  norma: z.string().describe('norma z wydaniem; podawaj ją razem z punktem'),
  punkt: z.string().describe('punkt normy'),
  x: zZmierzona.nullable().describe('m'),
  status: z.string(),
  opis: z.string(),
  przyjete: z.string().optional().describe('pole, którego nikt nie podał, a od którego zależy ten warunek'),
});

export type Warunek = z.output<typeof zWarunek>;

const zSkrotWarunku = zWarunek.pick({ zrodlo: true, nazwa: true, wytezenie: true });

type SkrotWarunku = z.output<typeof zSkrotWarunku>;

export const zLiczba = z.object({ co: z.string().min(1), wartosc: zZmierzona, jednostka: z.string(), zrodlo: z.string().min(1) });

export type Liczba = z.output<typeof zLiczba>;

export const liczba = (co: string, wartosc: number, jednostka: string, zrodlo: string): Liczba => ({ co, wartosc: zmierzona(wartosc), jednostka, zrodlo });

export const zWerdykt = z.object({
  spelnione: z.boolean().nullable().describe('null = nie wiadomo, powód w niesprawdzone albo niePoliczono'),
  przekroczone: z.array(zSkrotWarunku),
  niePoliczono: z.array(z.string()),
  niesprawdzone: z.array(z.string()).describe('części, których nośności nikt nie sprawdził'),
  decyduje: zSkrotWarunku.nullable().describe('najgorszy przekroczony, a gdy takich nie ma, najbliższy granicy'),
  zapas: zLiczba.optional().describe('ten sam zapas widzi użytkownik; nie licz go z wytezenie'),
  doWyjasnienia: z.array(z.string()).describe('nie psują werdyktu, ale trzeba o nich powiedzieć'),
  nieObejmuje: z.array(z.string()).describe('zakres, którego rachunek nie obejmuje, także gdy spelnione to true'),
});

export type Werdykt = z.output<typeof zWerdykt>;

export const zKolejneLiczby = z.object({ co: z.string().min(1), kolejno: z.array(zZmierzona), jednostka: z.string(), zrodlo: z.string().min(1) });

export const kolejneLiczby = (co: string, wartosci: readonly number[], jednostka: string, zrodlo: string): z.output<typeof zKolejneLiczby> => ({ co, kolejno: wartosci.map(zmierzona), jednostka, zrodlo });

export const zKrok = z.object({ symbol: z.string(), opis: z.string(), wzor: z.string(), podstawienie: z.string(), wynik: zZmierzona, jednostka: z.string(), norma: z.string(), punkt: z.string() });

export const krok = (k: Krok): z.output<typeof zKrok> => ({ symbol: k.symbol, opis: k.nazwa ?? k.opis, wzor: k.wzor, podstawienie: k.podstawienie, wynik: zmierzona(k.wynik), jednostka: k.jednostka, norma: nazwaZrodla(k), punkt: k.punkt });

export const warunek = (s: Sprawdzenie): Warunek => ({
  zrodlo: s.id, nazwa: s.nazwa, wartosc: zmierzona(s.wartosc), granica: zmierzona(s.granica), jednostka: s.jednostka, wytezenie: zmierzona(s.wytezenie), norma: nazwaZrodla(s), punkt: s.punkt, x: s.x === null ? null : zmierzona(s.x),
  status: s.status, opis: s.opis, ...(s.przyjete !== undefined && { przyjete: s.przyjete }),
});

const skrot = (s: Sprawdzenie): SkrotWarunku => ({ zrodlo: s.id, nazwa: s.nazwa, wytezenie: zmierzona(s.wytezenie) });

export interface Rachunek {
  sprawdzenia: readonly Sprawdzenie[];
  bledy: readonly string[];
  niesprawdzone: readonly string[];
  nieObejmuje: readonly string[];
  uwagi: readonly Uwaga[];
  kroki(zrodlo: string): readonly Krok[];
  zapas?(): { mnoznik: number; zrodlo: string };
}

export const nieLiczy = (bledy: readonly string[]): Rachunek => ({ sprawdzenia: [], bledy, niesprawdzone: [], nieObejmuje: [], uwagi: [], kroki: () => [] });

export const informacja = (tresc: string): Uwaga => ({ poziom: 'informacja', pole: '', tresc });

export const zdania = (uwagi: readonly Uwaga[]): string[] => uwagi.map((u) => u.tresc);

const bezMiejsca = (nazwa: string): string => nazwa.replace(/, (przęsło|podpora|wspornik) \S+$/, '');

function pytaniaRazem(pytania: readonly Sprawdzenie[]): string[] {
  const grupy = Map.groupBy(pytania, (s) => bezMiejsca(s.nazwa));

  return [...grupy.values()].map((g) => {
    const [naj, ...reszta] = g.toSorted((a, b) => b.wytezenie - a.wytezenie);

    return `${naj!.nazwa} (${naj!.id}): ${naj!.opis}${reszta.length > 0 ? ` To najgorsze z ${g.length} takich miejsc.` : ''}`;
  });
}

const NAJWIECEJ_PRZEKROCZONYCH = 20;

const czegoNiePokazano = (ile: number): string[] => (ile > NAJWIECEJ_PRZEKROCZONYCH ? [`Przekroczonych warunków jest ${ile}. Tu jest ${NAJWIECEJ_PRZEKROCZONYCH} najgorszych.`] : []);

export function werdykt({ sprawdzenia, bledy, niesprawdzone, nieObejmuje, uwagi, zapas }: Omit<Rachunek, 'kroki'>): Werdykt {
  const zle = sprawdzenia.filter((s) => s.status === 'przekroczone').toSorted((a, b) => b.wytezenie - a.wytezenie);
  const pytania = sprawdzenia.filter((s) => s.status !== 'przekroczone' && (s.wytezenie > 1 || s.przyjete !== undefined));
  const naj = zle[0] ?? decydujacy(sprawdzenia);
  const naGranicy = naGranicyBezZapasu(sprawdzenia);
  const wzrost = zle.length === 0 ? zapas?.() : undefined;

  return {
    spelnione: zle.length > 0 ? false : bledy.length > 0 || niesprawdzone.length > 0 || sprawdzenia.length === 0 ? null : true, przekroczone: zle.slice(0, NAJWIECEJ_PRZEKROCZONYCH).map(skrot), niePoliczono: [...bledy], niesprawdzone: [...niesprawdzone], decyduje: naj ? skrot(naj) : null, ...(wzrost && Number.isFinite(wzrost.mnoznik) && { zapas: liczba('o tyle mogą naraz wzrosnąć wszystkie obciążenia', (wzrost.mnoznik - 1) * 100, '%', wzrost.zrodlo) }),
    doWyjasnienia: [...czegoNiePokazano(zle.length), ...pytaniaRazem(pytania), ...(naGranicy ? [`${naGranicy.nazwa} (${naGranicy.id}) jest na granicy, ${Math.round(100 * naGranicy.wytezenie)}%. Nie rośnie z obciążeniem, ale po zmianie wymiarów może być przekroczony.`] : []), ...new Set(zdania(uwagi))], nieObejmuje: [...nieObejmuje],
  };
}

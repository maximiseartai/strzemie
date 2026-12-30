/** Co niszczyło belkę w laboratorium. Każdy rodzaj ma jedną wielkość, więc na wykresie nigdy nie stoją obok siebie kN i kNm. */
import type { BelkaZbadana, DaneSprawdzenia, GrupaBelek } from './typy.ts';

type Dane = DaneSprawdzenia['laboratoria'];

/** Jak bardzo różnią się między sobą takie same belki, jako część siły. Kolumna i zdanie pojawiają się dopiero z danymi. */
export type GrupaZRozrzutem = GrupaBelek & { takieSame?: number };

export type Rodzaj = 'zginanie' | 'scinanie' | 'skrecanie';

export const RODZAJE: Record<Rodzaj, { nazwa: string; pekla: string; przewidziana: string }> = {
  zginanie: { nazwa: 'Zginanie', pekla: 'Moment, przy którym pękła w laboratorium, kNm', przewidziana: 'Moment przewidziany przez program, kNm' },
  scinanie: { nazwa: 'Ścinanie', pekla: 'Siła, przy której pękła w laboratorium, kN', przewidziana: 'Siła przewidziana przez program, kN' },
  skrecanie: { nazwa: 'Skręcanie', pekla: 'Moment skręcający, przy którym pękła w laboratorium, kNm', przewidziana: 'Moment skręcający przewidziany przez program, kNm' },
};

/** Belkę skręcaną i zginaną naraz źródło opisuje czasem momentem zginającym albo siłą, więc o miejscu na wykresie decyduje to, co zmierzono, a nie grupa. */
const RODZAJ_WIELKOSCI: Record<BelkaZbadana['wielkosc'], Rodzaj> = { M: 'zginanie', V: 'scinanie', T: 'skrecanie' };
/** Nowa grupa w danych trafia do rodzaju po początku swojego identyfikatora. */
const rodzajGrupy = (id: string): Rodzaj => (id.startsWith('scinanie') ? 'scinanie' : id.startsWith('skrecanie') ? 'skrecanie' : 'zginanie');

export interface Wycinek {
  belki: BelkaZbadana[];
  grupy: GrupaZRozrzutem[];
  /** Tyle belek na dziesięć ma różnicę najwyżej `blad`. Zaokrąglone w dół. */
  naDziesiec: number;
}

export function wycinek(dane: Dane, rodzaj: Rodzaj, blad: number): Wycinek {
  const belki = dane.belki.filter((b) => RODZAJ_WIELKOSCI[b.wielkosc] === rodzaj);
  const wPasmie = belki.filter((b) => Math.abs(b.model - b.zmierzone) <= blad * b.zmierzone).length;
  return { belki, grupy: dane.grupy.filter((g) => rodzajGrupy(g.id) === rodzaj), naDziesiec: Math.floor((10 * wPasmie) / belki.length) };
}

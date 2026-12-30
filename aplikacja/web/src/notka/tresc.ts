/** Zdania i zestawienia notki. Zależą tylko od projektu i jego analizy. */
import { TABELA_ODDZIALYWAN, type Analiza, type Projekt, type Sprawdzenie } from '@strzemie/silnik';
import { liczba, wykorzystanie, zapis, zJednostka } from '../format.ts';
import { ekstremum } from '../wykresy/serie.ts';

const dotyczy = (s: Sprawdzenie): boolean => s.status !== 'nieDotyczy';
const naj = (a: Sprawdzenie, b: Sprawdzenie): Sprawdzenie => (b.wytezenie > a.wytezenie ? b : a);
const zMalej = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
/** Twarde spacje, bo „x = 0,85 m” nie może się przełamać. */
const gdzie = (x: number | null): string => (x === null ? '' : ` w\u00a0x\u00a0=\u00a0${zJednostka(x, 'polozenie')}`);
const WAGA: Record<Sprawdzenie['grupa'], number> = { nosnosc: 0, uzytkowalnosc: 1, konstrukcja: 2 };

function wymien(pozycje: readonly string[], ile: number): string {
  const widoczne = pozycje.slice(0, ile);
  if (pozycje.length > ile) return `${widoczne.join(', ')} i inne`;
  return widoczne.length < 2 ? widoczne.join('') : `${widoczne.slice(0, -1).join(', ')} i ${widoczne.at(-1)}`;
}

/** Jedno zdanie dla osoby, która przeczyta tylko pierwszą stronę. */
export function wniosek({ sprawdzenia, zapas }: Pick<Analiza, 'sprawdzenia' | 'zapas'>): string {
  const liczone = sprawdzenia.filter(dotyczy);
  const opis = (s: Sprawdzenie) => `${zMalej(s.nazwa)}${Number.isFinite(s.wytezenie) ? ` ${wykorzystanie(s.wytezenie)}` : ''}${gdzie(s.x)}`;
  // Niewystarczająca nośność jest ważniejsza niż każdy inny warunek, nawet mocniej przekroczony.
  const wgStatusu = (status: Sprawdzenie['status']) =>
    liczone.filter((s) => s.status === status).sort((a, b) => WAGA[a.grupa] - WAGA[b.grupa] || b.wytezenie - a.wytezenie);
  const zle = wgStatusu('przekroczone');
  if (zle.length > 0) return `Belka nie spełnia ${zle.length} z ${liczone.length} sprawdzanych warunków: ${wymien(zle.map(opis), 3)}.`;
  if (!Number.isFinite(zapas.mnoznik)) return 'Belka spełnia wszystkie sprawdzane warunki, a obecne obciążenia nie wyczerpią jej nośności.';
  const przyczyna = sprawdzenia.find((s) => s.id === zapas.przyczyna)?.nazwa ?? zapas.przyczyna;
  const blisko = wgStatusu('blisko');
  const naGranicy = blisko.length > 0 ? ` (na granicy: ${wymien(blisko.map((s) => zMalej(s.nazwa)), 3)})` : '';
  return `Belka spełnia wszystkie sprawdzane warunki${naGranicy}, a nośność wyczerpie się, gdy obciążenia obliczeniowe wzrosną ${zapis(zapas.mnoznik, 2)} raza: ${zMalej(przyczyna)}${gdzie(zapas.x)}.`;
}

export interface WierszSkrotu {
  s: Sprawdzenie;
  /** Ile warunków tego rodzaju ma belka, na przykład ugięć osobno w każdym przęśle. Wiersz pokazuje najgorszy. */
  ile: number;
}

export interface Skrot {
  wiersze: WierszSkrotu[];
  /** Zasady konstrukcyjne mają na pierwszej stronie jeden wspólny wiersz, a przekroczone także własny. */
  konstrukcja: { spelnione: number; wszystkie: number };
  /** Czy skrót coś pomija, więc notka potrzebuje pełnej tabeli. */
  niepelny: boolean;
}

/** Warunki na pierwszą stronę. Nośność jest w całości, także gdy nie dotyczy, żeby brak skręcania był widoczny. */
export function skrotWarunkow(sprawdzenia: readonly Sprawdzenie[]): Skrot {
  const konstrukcyjne = sprawdzenia.filter((s) => s.grupa === 'konstrukcja' && dotyczy(s));
  const przekroczone = konstrukcyjne.filter((s) => s.status === 'przekroczone');
  const pokazywane = sprawdzenia.filter((s) => s.grupa === 'nosnosc' || (s.grupa === 'uzytkowalnosc' && dotyczy(s)));
  const wiersze = [...Map.groupBy(pokazywane, (s) => s.nazwa.split(',')[0]!).values()].map((grupa) => ({ s: grupa.reduce(naj), ile: grupa.length }));
  return {
    wiersze: [...wiersze, ...przekroczone.map((s) => ({ s, ile: 1 }))],
    konstrukcja: { spelnione: konstrukcyjne.length - przekroczone.length, wszystkie: konstrukcyjne.length },
    niepelny: wiersze.length < sprawdzenia.length,
  };
}

/** Warunki, które decydują o belce: najbardziej wykorzystany w nośności i w użytkowalności oraz każdy przekroczony. */
export function miarodajne(sprawdzenia: readonly Sprawdzenie[]): string[] {
  const liczone = sprawdzenia.filter(dotyczy);
  const wybrane = new Set((['nosnosc', 'uzytkowalnosc'] as const).flatMap((g) => {
    const wGrupie = liczone.filter((s) => s.grupa === g);
    return wGrupie.length > 0 ? [wGrupie.reduce(naj).id] : [];
  }));
  return liczone.filter((s) => wybrane.has(s.id) || s.status === 'przekroczone').map((s) => s.id);
}

export interface MiejscePrzekroju {
  x: number;
  rozciagana: 'dol' | 'gora';
}

/** Przekroje w miejscach największych momentów. Drugi pojawia się, gdy belka jest wyraźnie zginana także w drugą stronę. */
export function miejscaPrzekrojow(analiza: Analiza | null, L: number): MiejscePrzekroju[] {
  const dol = analiza && ekstremum(analiza.x, analiza.sgn.Mmax, 1);
  const gora = analiza && ekstremum(analiza.x, analiza.sgn.Mmin, -1);
  const najwiekszy = Math.max(dol?.wartosc ?? 0, -(gora?.wartosc ?? 0));
  const wynik: MiejscePrzekroju[] = [];
  if (dol && dol.wartosc > 0.1 * najwiekszy) wynik.push({ x: dol.x, rozciagana: 'dol' });
  if (gora && -gora.wartosc > 0.1 * najwiekszy) wynik.push({ x: gora.x, rozciagana: 'gora' });
  return wynik.length > 0 ? wynik : [{ x: L / 2, rozciagana: 'dol' }];
}

export interface Kombinacja {
  nazwa: string;
  /** LaTeX. */
  wzor: string;
  punkt: string;
}

const tex = (v: number): string => zapis(v, 2).replace(',', '{,}');

export function kombinacje({ parametry: p, obciazenia }: Projekt): Kombinacja[] {
  const [G, Gred, Q] = [`${tex(p.gammaGsup)}\\,G`, `${tex(p.ksi)} \\cdot ${tex(p.gammaGsup)}\\,G`, tex(p.gammaQ)];
  const towarzyszace = `${Q}\\sum_{i>1} \\psi_{0,i}\\,Q_i`;
  const podstawowe: Kombinacja[] = p.kombinacja === '6.10'
    ? [{ nazwa: 'Obliczeniowa', wzor: `${G} + ${Q}\\,Q_1 + ${towarzyszace}`, punkt: '6.10' }]
    : [
        { nazwa: 'Obliczeniowa, pierwsza z pary', wzor: `${G} + ${Q}\\sum_{i} \\psi_{0,i}\\,Q_i`, punkt: '6.10a' },
        { nazwa: 'Obliczeniowa, druga z pary', wzor: `${Gred} + ${Q}\\,Q_1 + ${towarzyszace}`, punkt: '6.10b' },
      ];
  const wyjatkowa: Kombinacja[] = obciazenia.some((o) => TABELA_ODDZIALYWAN[o.dzialanie].grupa === 'wyjatkowe')
    ? [{ nazwa: 'Obliczeniowa wyjątkowa', wzor: 'G + A_d + \\psi_{1,1}\\,Q_1 + \\sum_{i>1} \\psi_{2,i}\\,Q_i', punkt: '6.11b' }]
    : [];
  return [
    ...podstawowe,
    ...wyjatkowa,
    { nazwa: 'Charakterystyczna', wzor: 'G + Q_1 + \\sum_{i>1} \\psi_{0,i}\\,Q_i', punkt: '6.14b' },
    { nazwa: 'Quasi-stała', wzor: 'G + \\sum_{i} \\psi_{2,i}\\,Q_i', punkt: '6.16b' },
  ];
}

export const zakresX = (od: number, doo: number, L: number): string =>
  od <= 0 && doo >= L ? 'cała długość' : `${liczba(od, 'polozenie')}–${zJednostka(doo, 'polozenie')}`;

import { pl } from '../zapis.ts';
import type { ElementRysunku } from './dxf.ts';
import { linia, napis } from './kreski.ts';
import { zestawienieStali, type Pozycja, type SpisStali } from './spis.ts';

const KOLUMNY = [['Nr', 4], ['ø [mm]', 6], ['Kształt [mm]', 26], ['Długość [mm]', 12], ['Liczba', 7]] as const;

const KOLUMNA_SREDNICY = 8.4;

const WIERSZ = 2;

const TYTUL = 1.6;

export function opisKsztaltu({ ksztalt: { odcinki, haki, srednicaOkregu }, zmienna }: Pick<Pozycja, 'ksztalt' | 'zmienna'>): string {
  const zamkniete = odcinki.length === 4 && odcinki[0] === odcinki[2] && odcinki[1] === odcinki[3];
  const hak = haki.poczatek ? `, haki 135° po ${pl(haki.poczatek.prosty)}` : '';

  if (zmienna) return `od ${zmienna[0]} do ${zmienna[1]}`;

  if (srednicaOkregu !== undefined) return `ø${pl(srednicaOkregu)}${hak}`;

  return (zamkniete ? `${odcinki[0]} x ${odcinki[1]}` : odcinki.join(' + ')) + hak;
}

const wierszSumy = (podpis: string, wartosci: readonly string[]): string[] => ['', '', podpis, '', '', ...wartosci];

export interface MiejsceTabeli {
  readonly nazwa: string;
  readonly y: number;
  readonly pismo: number;
  readonly uwagi: readonly string[];
}

export function tabelaWykazu(spis: SpisStali, { nazwa, y: odY, pismo, uwagi }: MiejsceTabeli): ElementRysunku[] {
  const z = zestawienieStali(spis);
  const jednaStal = new Set(z.kolumny.map((k) => k.gatunek)).size === 1;

  const wiersze: readonly (readonly string[])[] = [
    [...KOLUMNY.map(([n]) => n), ...z.kolumny.map((k) => `ø${pl(k.srednica)}${jednaStal ? '' : ` ${k.gatunek}`} [m]`)],
    ...z.wiersze.map(({ pozycja: p, wKolumnach }) => [String(p.nr), pl(p.srednica), opisKsztaltu(p), `${p.zmienna ? 'średnio ' : ''}${p.dlugosc}`, String(p.liczba), ...wKolumnach.map((v) => (v === null ? '' : pl(v, 2)))]),
    wierszSumy('Długość razem [m]', z.kolumny.map((k) => pl(k.dlugosc, 2))),
    wierszSumy('Masa 1 m [kg]', z.kolumny.map((k) => pl(k.masaMetra, 3))),
    wierszSumy('Masa [kg]', z.kolumny.map((k) => pl(k.masa, 1))),
    wierszSumy(`Masa stali ${jednaStal ? `${z.kolumny[0]?.gatunek ?? ''} ` : ''}[kg]`, z.kolumny.map((_, i) => (i === z.kolumny.length - 1 ? pl(z.masa, 1) : ''))),
  ];

  const y = (i: number): number => odY - WIERSZ * pismo * i;
  const szerokosci = [...KOLUMNY.map(([, w]) => w * pismo), ...z.kolumny.map(() => KOLUMNA_SREDNICY * pismo)];
  let szer = 0;
  const granice = [0, ...szerokosci.map((w) => (szer += w))];

  return [
    napis('WYKAZ', [0, odY + pismo], `Wykaz stali: ${nazwa}`, TYTUL * pismo),
    ...Array.from({ length: wiersze.length + 1 }, (_, i) => linia('WYKAZ', [0, y(i)], [szer, y(i)])),
    ...granice.map((g) => linia('WYKAZ', [g, y(0)], [g, y(wiersze.length)])),
    ...wiersze.flatMap((w, i) => w.flatMap((t, k) => (t ? [napis('WYKAZ', [granice[k]! + pismo / 2, y(i + 1) + pismo / 2], t, pismo)] : []))),
    ...uwagi.map((u, i) => napis('OPISY', [0, y(wiersze.length) - 2 * pismo * (i + 1)], u, pismo)),
  ];
}

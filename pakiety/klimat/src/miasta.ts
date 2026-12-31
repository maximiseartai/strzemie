import type { DaneHali } from './dane.ts';

export interface Miasto {
  nazwa: string;
  snieg: DaneHali['snieg']['strefa'];
  wiatr: DaneHali['wiatr']['strefa'];
  stacjaNpm: number;
}

export const ZRODLA_MIAST = {
  snieg: 'PN-EN 1991-1-3:2005, rysunek NB.1',
  wiatr: 'PN-EN 1991-1-4:2008, rysunek NA.1',
  wysokosc: 'NOAA Integrated Surface Database',
} as const;

const miasto = (nazwa: string, snieg: Miasto['snieg'], wiatr: Miasto['wiatr'], stacjaNpm: number): Miasto => ({ nazwa, snieg, wiatr, stacjaNpm });

export const MIASTA: readonly Miasto[] = [
  miasto('Biała Podlaska', 3, 1, 147),
  miasto('Białystok', 4, 1, 151),
  miasto('Częstochowa', 2, 1, 295),
  miasto('Gdańsk', 3, 2, 16),
  miasto('Gorzów Wielkopolski', 2, 1, 73),
  miasto('Katowice', 2, 1, 284),
  miasto('Kielce', 3, 1, 261),
  miasto('Kraków', 3, 1, 237),
  miasto('Lublin', 3, 1, 240),
  miasto('Łódź', 2, 1, 184),
  miasto('Nowy Sącz', 3, 3, 295),
  miasto('Olsztyn', 4, 1, 137),
  miasto('Płock', 2, 1, 109),
  miasto('Poznań', 2, 1, 94),
  miasto('Słupsk', 3, 2, 65),
  miasto('Suwałki', 4, 1, 186),
  miasto('Toruń', 2, 1, 72),
  miasto('Warszawa', 2, 1, 110),
  miasto('Wrocław', 1, 1, 122),
  miasto('Zamość', 3, 1, 213),
  miasto('Zielona Góra', 1, 1, 192),
];

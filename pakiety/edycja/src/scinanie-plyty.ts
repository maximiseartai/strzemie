import type { Plyta, ScinaniePrzyPodporze } from '@strzemie/powierzchnie';
import type { Sprawdzenie } from '@strzemie/silnik';
import { sprawdzenie, zeZrodlem } from '@strzemie/silnik/wspolne';
import { wykorzystanie, zapis, zJednostka } from './format.ts';

export const nazwaScinania = (p: Pick<Plyta, 'podpory'>, { podpora }: Pick<ScinaniePrzyPodporze, 'podpora'>): string => `Podpora ${p.podpory.findIndex((v) => v.id === podpora.id) + 1}`;

export const nieWytrzymaScinania = ({ wykorzystanie: w }: Pick<ScinaniePrzyPodporze, 'wykorzystanie'>): boolean => w > 1;

const POWOD = {
  'beton krzyzulcow': 'Beton między rysami się zmiażdży i pręty tego nie zmienią.',
  'cienka plyta': 'W płycie cieńszej niż 200 mm prętów na ścinanie się nie stosuje, 9.3.2(1).',
} as const;

const grubosc = ({ gruboscBezPretowMm }: ScinaniePrzyPodporze, poczatek: string): string => (gruboscBezPretowMm === null ? 'Sama grubość tego nie załatwi. Dodaj podporę albo zmniejsz obciążenie.' : `${poczatek} płyta o grubości ${zJednostka(gruboscBezPretowMm, 'wymiar')}.`);

export function coZeScinaniem(m: ScinaniePrzyPodporze): string {
  const { wynik: { zbrojenie } } = m;

  switch (zbrojenie.rodzaj) {
    case 'niepotrzebne': return 'Beton wytrzyma bez prętów na ścinanie.';
    case 'dobrane': return `Sam beton nie wystarczy. Potrzeba pionowych prętów, ${zapis(zbrojenie.prety.aswCm2NaM2, 1)}\u202fcm² na metr kwadratowy płyty przy podporze. ${grubosc(m, 'Bez nich wystarczy')}`;
    case 'niewystarczy': return `Płyta zostanie ścięta przy podporze, wykorzystanie to ${wykorzystanie(m.wykorzystanie)}. ${POWOD[zbrojenie.powod]} ${grubosc(m, 'Wystarczy')}`;
    default: return zbrojenie satisfies never;
  }
}

export function sprawdzenieScinania(p: Plyta, m: ScinaniePrzyPodporze): Sprawdzenie {
  const { wynik: { dane: { v }, zbrojenie }, wykorzystanie: wytezenie } = m;
  const opis = coZeScinaniem(m);
  const wartosc = Math.abs(v);

  return zeZrodlem('EC2-1-1:2008', sprawdzenie({
    id: `scinanie-${m.podpora.id}`, nazwa: `Ścinanie, ${nazwaScinania(p, m).toLowerCase()}`, grupa: 'nosnosc', punkt: zbrojenie.rodzaj === 'niepotrzebne' || (zbrojenie.rodzaj === 'niewystarczy' && zbrojenie.powod === 'cienka plyta') ? '6.2.2(1)' : '6.2.3(3)', warunek: 'max', jednostka: 'kN/m', x: null,
    wartosc, granica: wytezenie > 0 ? wartosc / wytezenie : m.wynik.nosnoscBetonu, wytezenie, opis: { dobrze: opis, zle: opis },
  }));
}

export const scinanieWgWykorzystania = (scinanie: readonly ScinaniePrzyPodporze[]): ScinaniePrzyPodporze[] => scinanie.toSorted((a, b) => b.wykorzystanie - a.wykorzystanie);

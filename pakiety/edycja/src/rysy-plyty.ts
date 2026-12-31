import type { RysaWarstwy, Warstwa } from '@strzemie/powierzchnie';
import type { Sprawdzenie } from '@strzemie/silnik';
import { sprawdzenie, zeZrodlem } from '@strzemie/silnik/wspolne';
import { zapis, zJednostka } from './format.ts';

export const NAZWA_RYSY: Readonly<Record<Warstwa, string>> = { dolX: 'Dołem w poprzek x', dolY: 'Dołem w poprzek y', goraX: 'Górą w poprzek x', goraY: 'Górą w poprzek y' };

export const zaSzeroka = ({ wykorzystanie }: Pick<RysaWarstwy, 'wykorzystanie'>): boolean => wykorzystanie > 1;

export function coZRysa({ wynik: { w, zarysowane }, granica, prety: { srednica }, wystarczyRozstaw, wykorzystanie }: RysaWarstwy): string {
  if (!zarysowane) return 'Beton tu nie pęka.';
  const szerokosc = `Rysa ma ${zapis(w, 2)} mm, wolno ${zapis(granica, 1)} mm.`;

  if (wykorzystanie <= 1) return szerokosc;

  return `${szerokosc} ${wystarczyRozstaw === null ? 'Zagęszczenie tych prętów nie wystarczy. Weź cieńsze pręty albo grubszą płytę.' : `Wystarczą pręty ⌀${zapis(srednica, 0)} co ${zJednostka(wystarczyRozstaw, 'wymiar')}.`}`;
}

export function sprawdzenieRysy(m: RysaWarstwy): Sprawdzenie {
  const opis = coZRysa(m);

  return zeZrodlem('EC2-1-1:2008', sprawdzenie({ id: `rysa-${m.warstwa}`, nazwa: `Rysy ${NAZWA_RYSY[m.warstwa].toLowerCase()}`, grupa: 'uzytkowalnosc', punkt: '7.3.4(1)', warunek: 'max', jednostka: 'mm', x: null, wartosc: m.wynik.w, granica: m.granica, wytezenie: m.wykorzystanie, opis: { dobrze: opis, zle: opis } }));
}

export const rysyWgWykorzystania = (rysy: readonly RysaWarstwy[]): RysaWarstwy[] => rysy.toSorted((a, b) => b.wykorzystanie - a.wykorzystanie);

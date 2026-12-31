import { describe, expect, it } from 'vitest';
import { ilePrzykrywa, wolneMiejsce, type Ramka } from '../src/api/wolne-miejsce.ts';

const TELEFON = { szer: 390, wys: 844 };

const POWIADOMIENIE = { szer: 358, wys: 60 };

const wiersze = (od: number, ile: number, wysokosc = 44): Ramka[] => Array.from({ length: ile }, (_, i) => ({ left: 0, right: 390, top: od + i * wysokosc, bottom: od + (i + 1) * wysokosc }));

const przyciski = (ile: number): Ramka[] => Array.from({ length: ile }, (_, i) => {
  const [left, top] = [(i * 137) % 340, (i * 211) % 800];

  return { left, top, right: left + 50, bottom: top + 44 };
});

describe('miejsce powiadomienia', () => {
  it('na pustym ekranie stoi w prawym dolnym rogu, nad legendą mapy', () => {
    expect(wolneMiejsce({ szer: 300, wys: 60 }, { szer: 1440, wys: 900 }, [])).toEqual({ left: 1124, bottom: 56 });
  });

  it('nad listą wierszy staje w pierwszej przerwie, w której się mieści', () => {
    const zajete = [...wiersze(0, 5), ...wiersze(320, 11)];
    const miejsce = wolneMiejsce(POWIADOMIENIE, TELEFON, zajete);

    expect(ilePrzykrywa(miejsce, POWIADOMIENIE, TELEFON, zajete)).toBe(0);
    expect(TELEFON.wys - miejsce.bottom).toBeLessThan(320);
  });

  it('gdy przerwy nie ma, przykrywa najmniej rzeczy i nie wychodzi z okna', () => {
    const zajete = [...wiersze(0, 10, 20), ...wiersze(200, 15)];
    const { left, bottom } = wolneMiejsce(POWIADOMIENIE, TELEFON, zajete);

    expect(ilePrzykrywa({ left, bottom }, POWIADOMIENIE, TELEFON, zajete)).toBe(2);
    expect(left).toBeGreaterThanOrEqual(0);
    expect(bottom + POWIADOMIENIE.wys).toBeLessThanOrEqual(TELEFON.wys);
  });

  it.each([5, 10, 20, 40])('przy %i rozrzuconych przyciskach żadne miejsce z siatki nie jest lepsze', (ile) => {
    const zajete = przyciski(ile);
    const wybrane = ilePrzykrywa(wolneMiejsce(POWIADOMIENIE, TELEFON, zajete), POWIADOMIENIE, TELEFON, zajete);

    for (let bottom = 56; bottom <= 760; bottom += 8) expect(ilePrzykrywa({ left: 16, bottom }, POWIADOMIENIE, TELEFON, zajete)).toBeGreaterThanOrEqual(wybrane);
  });
});

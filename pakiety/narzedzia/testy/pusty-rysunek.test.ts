import { pusta } from '@strzemie/edycja/powierzchnia-wzory';
import { pustyUklad } from '@strzemie/edycja/uklad';
import { describe, expect, it } from 'vitest';
import { rozmowa } from './pomoc.ts';

describe('pusty rysunek', () => {
  it('daje się odczytać, narysować od zera i cofnąć, a pytanie o liczby mówi, że nie ma czego liczyć', async () => {
    const k = rozmowa(pustyUklad());
    const pusto = await k.wolaj('stan');
    expect(pusto).toMatchObject({ rodzaj: 'konstrukcja', czesci: [], liczby: [], werdykt: { spelnione: null, niePoliczono: [expect.stringMatching(/^Rysunek konstrukcji jest pusty/)] } });
    expect(await k.blad('policz', { pytanie: { o: 'warunki' } })).toBe(pusto.werdykt.niePoliczono[0]);
    expect(await k.zmien({ co: 'dodaj', rodzaj: 'pret', dane: { od: { x: 0, y: 0 }, do: { x: 5, y: 0 } } }, { co: 'dodaj', rodzaj: 'podpora', dane: { wezel: 'A', rodzaj: 'utwierdzenie' } })).toMatchObject({ zmieniono: true, po: { niePoliczono: [] } });
    expect(await k.zmien({ co: 'cofnij' })).toMatchObject({ po: { niePoliczono: pusto.werdykt.niePoliczono } });
  });
  it('popraw na pustym rysunku nie mówi, że konstrukcja stoi', async () => {
    const k = rozmowa(pustyUklad());
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ co: 'popraw', nr: 0 }] })).toMatch(/^Nic nie zmieniono\. Rysunek konstrukcji jest pusty/);
  });
  it.each(['tarcza', 'plyta'] as const)('%s bez obrysu: niczego nie da się dodać, a agent nie mówi, że dodał', async (praca) => {
    const k = rozmowa(pusta(praca));

    for (const { rodzaj, dane } of [{ rodzaj: 'otwor', dane: { x: 1, y: 1, b: 1, h: 1 } }, { rodzaj: 'podpora', dane: { x: 0, y: 0, rodzaj: praca === 'tarcza' ? 'krawedz' : 'podparta' } }, { rodzaj: 'obciazenie', dane: { q: 5, x: 0, y: 0 } }]) {
      expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ co: 'dodaj', rodzaj, dane }] }), rodzaj).toMatch(/^Nic nie zmieniono\. Rysunek jest pusty\. Obrys rysuje użytkownik/);
    }

    expect(k.okno.krokow()).toBe(0);
  });
  it.each(['tarcza', 'plyta'] as const)('%s bez obrysu: stan się czyta, a zmiana odpowiada po polsku', async (praca) => {
    const k = rozmowa(pusta(praca));
    expect((await k.wolaj('stan')).werdykt.niePoliczono).toEqual([expect.stringMatching(/^Rysunek jest pusty/)]);
    expect(await k.blad('zmien', { wersja: await k.wersja(), dzialania: [{ co: 'ustaw', gdzie: 'grubosc', wartosc: 300 }] })).toMatch(/^Nic nie zmieniono\. Rysunek jest pusty/);
  });
});

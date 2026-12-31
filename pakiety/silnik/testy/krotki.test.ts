import { describe, expect, it } from 'vitest';
import { element, klucze, kolejnePary, ostatni, paryWKolo, trojkiWKolo, wPare, wTrojke, wymagane } from '../src/krotki.ts';

describe('pary i trójki', () => {
  it('kolejne pary łączą sąsiadów, a w koło także ostatni z pierwszym', () => {
    expect(kolejnePary([1, 2, 3])).toEqual([[1, 2], [2, 3]]);
    expect(paryWKolo([1, 2, 3])).toEqual([[1, 2], [2, 3], [3, 1]]);
    expect([kolejnePary([]), paryWKolo([]), kolejnePary([1]), paryWKolo([1])]).toEqual([[], [], [], [[1, 1]]]);
  });

  it('trójki w koło zaczynają się od pierwszego punktu, więc kolejność punktów zostaje', () => {
    expect(trojkiWKolo([1, 2, 3, 4])).toEqual([[4, 1, 2], [1, 2, 3], [2, 3, 4], [3, 4, 1]]);
    expect(trojkiWKolo([])).toEqual([]);
  });

  it('zero i pusty napis są zwykłymi elementami', () => {
    expect(paryWKolo([0, 5])).toEqual([[0, 5], [5, 0]]);
    expect(kolejnePary(['', 'a'])).toEqual([['', 'a']]);
    expect(ostatni([4, 0])).toBe(0);
  });

  it('para i trójka zachowują kolejność', () => {
    expect([wPare([1, 2], (v) => -v), wTrojke([1, 2, 3], (v) => -v)]).toEqual([[-1, -2], [-1, -2, -3]]);
  });
});

describe('brak nie przechodzi po cichu', () => {
  it('błąd mówi, czego brakuje', () => {
    expect(() => wymagane(null, 'profil IPE 999')).toThrow('Brakuje: profil IPE 999.');
    expect(wymagane(0, 'liczba')).toBe(0);
  });

  it('numer spoza tablicy to błąd, a nie NaN', () => {
    expect(() => element(new Float64Array(2), 2)).toThrow('Tablica ma 2 liczb, a czytany jest numer 2.');
    expect(element([7, 8], 1)).toBe(8);
  });

  it('klucze mają typ kluczy obiektu', () => {
    expect(klucze({ b: 1, a: 2 })).toEqual(['b', 'a']);
  });
});

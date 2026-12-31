import { describe, expect, it } from 'vitest';
import { nowyProjekt } from '@strzemie/silnik';
import { nazwaPliku, projektZTekstu } from '../src/api/klient.ts';

describe('projekt z pliku', () => {
  it('odtwarza ten sam projekt', () => {
    expect(projektZTekstu(JSON.stringify(nowyProjekt(), null, 2))).toEqual({ ok: true, projekt: nowyProjekt() });
  });
  it('mówi, co jest nie tak', () => {
    expect(projektZTekstu('{')).toEqual({ ok: false, powod: 'To nie jest plik JSON.' });
    expect(projektZTekstu('[]')).toEqual({ ok: false, powod: 'To nie jest projekt Strzemienia.' });
    const zepsuty = { ...nowyProjekt(), belka: { ...nowyProjekt().belka, dlugosc: -1 } };
    expect(projektZTekstu(JSON.stringify(zepsuty))).toEqual({ ok: false, powod: 'Długość belki: od 0,2 do 60\u202fm.' });
    const { belka: _, ...bezBelki } = nowyProjekt();
    expect(projektZTekstu(JSON.stringify(bezBelki))).toEqual({ ok: false, powod: 'Brakujące lub błędne pola: belka.' });
  });
});

it('nazwa pliku nie zawiera znaków zakazanych w Windows i nigdy nie jest pusta', () => {
  expect(nazwaPliku('Belka 3/4: "oś C"', 'json')).toBe('Belka 3 4 oś C.json');
  expect(nazwaPliku(' ... ', 'csv')).toBe('belka.csv');
});

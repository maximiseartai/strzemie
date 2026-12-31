import { describe, expect, expectTypeOf, it } from 'vitest';
import { bezZrodel, ciag, czlon, droga, Liczba, nieDecyduje, podstaw, takze, Wybor, wpisz, wpiszKrotko, zrodlaKroku } from '../src/liczba.ts';
import type { Krok } from '../src/wyniki.ts';

type Wstawka = Parameters<typeof podstaw>[1];

const dokument = { belka: { b: 300, h: 500 }, prety: [{ srednica: 20 }, { srednica: 16 }], gruby: { srednica: 20 }, cienki: { srednica: 16 }, beton: 'C30/37' };

const krok = (symbol: string, wynik: number, zeZrodlami: Pick<Krok, 'podstawienie' | 'z'>): Krok => ({ symbol, opis: 'Krok na próbę.', wzor: symbol, jednostka: 'mm', punkt: '6.1', wynik, ...zeZrodlami });

const sciezki = (liczba: Liczba): string[] => droga(liczba).dane.map((d) => d.sciezka.join('.')).toSorted();

describe('liczba ze źródłem', () => {
  it('goła liczba, tekst i podrobiony obiekt nie wchodzą we wzór', () => {
    expectTypeOf<Liczba>().toExtend<Wstawka>();
    expectTypeOf<number>().not.toExtend<Wstawka>();
    expectTypeOf<string>().not.toExtend<Wstawka>();
    expectTypeOf<{ wartosc: number; jednostka: string; pochodzenie: Liczba['pochodzenie']; krok: null }>().not.toExtend<Wstawka>();
    expectTypeOf<readonly Liczba[]>().not.toExtend<NonNullable<Krok['z']>>();
    expectTypeOf(podstaw).parameter(1).not.toBeNullable();
  });

  it('liczba z dokumentu zna swoje miejsce, także w tablicy', () => {
    const { belka, prety } = Liczba.dane(dokument);

    expect(belka.b.wartosc).toBe(300);
    expect(sciezki(belka.b)).toEqual(['belka.b']);
    expect(prety.flatMap((p) => sciezki(p.srednica))).toEqual(['prety.0.srednica', 'prety.1.srednica']);
  });

  it('wybór z listy też jest źródłem, ale tylko czytany z dokumentu', () => {
    expect(Wybor.zPola(Liczba.dane(dokument), 'beton')).toMatchObject({ wartosc: 'C30/37', miejsce: { sciezka: ['beton'] } });
    expect(() => Wybor.zPola(dokument, 'beton')).toThrow('Liczba.dane');
  });
});

describe('podstawienie razem ze źródłami', () => {
  const { belka, gruby, cienki } = Liczba.dane(dokument);

  it('tekst i źródła powstają z tych samych liczb', () => {
    const { podstawienie, z } = podstaw`\frac{${belka.b}}{${wpisz(belka.h, 2, 1e-3)}} \cdot 10^{-3}`;

    expect(podstawienie).toBe(String.raw`\frac{300{,}0}{0{,}50} \cdot 10^{-3}`);
    expect(z).toEqual([belka.b, belka.h]);
  });

  it('krótki zapis gubi zera po przecinku, a nie źródło', () => {
    const iloczyn = krok('b', 450, podstaw`${wpiszKrotko(belka.b)} \cdot ${wpiszKrotko(Liczba.przyjeta('Na próbę', 1.5, 'm'))}`);

    expect(iloczyn.podstawienie).toBe(String.raw`300 \cdot 1{,}5`);
    expect(sciezki(Liczba.zKroku(iloczyn))).toEqual(['belka.b']);
  });

  it('gałąź, która przegrywa w min(), zostaje we wzorze, ale nie jest źródłem', () => {
    const ulamek = czlon`\frac{${wpiszKrotko(belka.h)}}{${wpiszKrotko(gruby.srednica)}}`;
    const przegrywa = krok('b', 20, podstaw`\min(${nieDecyduje(ulamek)}; ${wpiszKrotko(gruby.srednica)}; ${nieDecyduje(belka.b, 0)})`);

    expect(przegrywa.podstawienie).toBe(String.raw`\min(\frac{500}{20}; 20; 300)`);
    expect(sciezki(Liczba.zKroku(przegrywa))).toEqual(['gruby.srednica']);
  });

  it('człony, suma i to, czego nie widać w tekście, niosą swoje źródła', () => {
    const suma = ciag([czlon`2 \cdot ${gruby.srednica}`, wpisz(cienki.srednica, 0)], ' + ');
    const { podstawienie, z } = podstaw`${suma}${takze([belka.h])}`;

    expect(podstawienie).toBe(String.raw`2 \cdot 20{,}0 + 16`);
    expect(z).toEqual([gruby.srednica, cienki.srednica, belka.h]);
  });

  it('droga idzie przez kroki aż do danych', () => {
    const a = krok('a', 150, podstaw`\frac{${belka.b}}{2}`);
    const d = krok('d', 350, podstaw`${belka.h} - ${Liczba.zKroku(a)}`);

    expect(sciezki(Liczba.zKroku(d))).toEqual(['belka.b', 'belka.h']);
    expect(droga(Liczba.zKroku(d)).liczby.flatMap((l) => l.krok?.symbol ?? []).toSorted()).toEqual(['a', 'd']);
  });

  it('kopia kroku ze zmienionym opisem prowadzi tam, gdzie oryginał', () => {
    const wzor = krok('a', 150, podstaw`\frac{${belka.b}}{2}`);

    expect(sciezki(Liczba.zKroku({ ...wzor, opis: 'Inny opis.' }))).toEqual(sciezki(Liczba.zKroku(wzor)));
  });
});

describe('droga nie udaje, że zna źródło', () => {
  it.each([
    ['krok bez źródeł', Liczba.zKroku(krok('a', 1, { podstawienie: '1' }))],
    ['krok z powodem, czemu ich nie ma', Liczba.zKroku(krok('a', 1, bezZrodel('Suma przypadków obciążeń.', '1')))],
    ['rachunek z pustą listą', Liczba.zRachunku('a', 1, 'mm', [])],
    ['krok po drodze z wątku roboczego', Liczba.zKroku(structuredClone(krok('a', 300, podstaw`${Liczba.przyjeta('Na próbę', 1, 'mm')}`)))],
  ])('%s urywa drogę', (_, liczba) => {
    expect(droga(liczba).urwana).toEqual([liczba]);
  });

  it('krok po drodze z wątku roboczego nie ma źródeł, zamiast mieć fałszywe', () => {
    expect(zrodlaKroku(structuredClone(krok('a', 300, podstaw`${Liczba.przyjeta('Na próbę', 1, 'mm')}`)))).toBeNull();
  });

  it('liczba przyjęta i z normy niczego nie urywa', () => {
    const zero = Liczba.przyjeta('Żaden pręt nie pracuje', 0, 'kN');
    const gamma = Liczba.zNormy(1.4, { norma: 'EC2-1-1:2008', punkt: '2.4.2.4' });

    expect(droga(Liczba.zRachunku('suma', 1.4, '', [zero, gamma]))).toMatchObject({ dane: [], urwana: [] });
  });
});

import { describe, expect, it } from 'vitest';
import { nowyProjekt, projektStartowy, type Projekt } from '@strzemie/silnik';
import { kolejka, sprzecznosc, zadanieZTekstu, zapiszZadanie, type Zadanie } from '@strzemie/zadania';
import { noweZadanie, takSamoJak, zacznijZmieniac, zmienne, zmienWzor, zostawStala } from '@strzemie/edycja/zadanie';
import { licz } from '../src/zadania/licz.ts';
import { odpadajace, wynik, zakresParametru, zdanieOceny } from '../src/zadania/opis.ts';
import { ulozRysunek } from '../src/zadania/uklad.ts';

const start = noweZadanie(projektStartowy(), 7);
const pole = (z: Zadanie, nazwa: string) => zmienne(z).pola.find((p) => p.nazwa === nazwa)!;
const klik = (z: Zadanie, ...nazwy: string[]) => nazwy.reduce((q, n) => zacznijZmieniac(q, pole(q, n)), z);

describe('układanie z klikania', () => {
  it('nowe zadanie i każda kliknięta liczba dają poprawny plik', () => {
    const z = klik(start, 'Rozpiętość AB', 'Użytkowe', 'Słup na belce', 'Słup na belce, od podpory A', 'Wysokość', 'Beton');
    expect(sprzecznosc(z)).toBeNull();
    const wczytane = zadanieZTekstu(zapiszZadanie(z));
    expect(wczytane.ok && wczytane.zadanie).toEqual(z);
    expect(Object.keys(z.parametry)).toEqual(['L', 'q', 'P', 'a', 'h', 'beton']);
  });

  it('cofnięta liczba nie zostawia po sobie śladu', () => {
    const z = klik(start, 'Rozpiętość AB', 'Użytkowe');
    expect(zostawStala(zostawStala(z, pole(z, 'Użytkowe')), pole(z, 'Rozpiętość AB'))).toEqual(start);
  });

  it('dwa przęsła biorą jedną zmienną, a po odłączeniu mają znowu osobne', () => {
    const wzor = nowyProjekt();
    const B = wzor.belka.podpory[1]!;
    const dwa: Projekt = { ...wzor, belka: { dlugosc: 12, podpory: [wzor.belka.podpory[0]!, B, { ...B, id: 'C', x: 12 }] } };
    const z = klik(noweZadanie(dwa, 1), 'Rozpiętość AB', 'Rozpiętość BC');
    expect(Object.keys(z.parametry)).toEqual(['L1', 'L2']);
    const rowne = takSamoJak(z, pole(z, 'Rozpiętość BC'), 'L1');
    expect([Object.keys(rowne.parametry), rowne.dane['belka.dlugosc']]).toEqual([['L1'], '=2*L1']);
    expect(zostawStala(rowne, pole(rowne, 'Rozpiętość BC')).dane['belka.dlugosc']).toBe('=L1+6');
  });

  it('poprawiona belka zachowuje zakresy, także gdy obciążenia mają inną kolejność', () => {
    const z = klik(start, 'Użytkowe', 'Rozpiętość AB', 'Słup na belce');
    const p = projektStartowy();
    const inna: Projekt = { ...p, przekroj: { ksztalt: 'prostokat', b: 250, h: 600 }, obciazenia: [p.obciazenia[2]!, p.obciazenia[1]!] };
    const nowe = zmienWzor(z, inna);
    expect(sprzecznosc(nowe)).toBeNull();
    expect(nowe.parametry).toEqual(z.parametry);
    expect(nowe.dane).toMatchObject({ 'obciazenia.0.P': '=P', 'obciazenia.1.q1': '=q', 'belka.dlugosc': '=L' });
  });
});

describe('liczenie w tle', () => {
  it('najpierw przykłady, na końcu klucz tych samych belek co w kolejce', () => {
    const z = klik(start, 'Rozpiętość AB', 'Użytkowe', 'Wysokość');
    const kroki = [...licz({ zadanie: z, od: 31, ile: 5, podglad: true })].map((p) => ({ probka: p.probka.length, klucz: p.klucz }));
    const k = kolejka(z);
    k.doNumeru(35);
    expect(kroki[0]!.probka).toBeGreaterThanOrEqual(6);
    expect(kroki.at(-1)!.klucz).toEqual(k.warianty.slice(30));
  });
});

describe('zdania i liczby', () => {
  it('mówią po polsku i bez zgadywania', () => {
    const symbol = (id: string) => id;
    expect(zdanieOceny({ rodzaj: 'dalej', od: 'M_Ed' }, symbol)).toBe('Ten krok jest dobry. Błąd jest wcześniej, w M_Ed.');
    expect([1000, 0.01].map((razy) => zdanieOceny({ rodzaj: 'jednostka', razy }, symbol))).toEqual(['Zła jednostka: liczba jest 1\u202f000 razy za duża.', 'Zła jednostka: liczba jest 100 razy za mała.']);
    expect([213.456, 0.077461, 0, NaN].map((v) => wynik(v, 4))).toEqual(['213,5', '0,07746', '0,000', '–']);
    expect(zakresParametru({ nazwa: 'L', jednostka: 'm', od: 5, do: 7, co: 0.25 })).toBe('5 do 7\u202fm');
    expect(odpadajace({ dane: 0, uklad: 1, mechanizm: 0, zbrojenie: 9, warunek: 0 }, 60)).toBe('Odpada 17% kombinacji, bo belki nie da się zazbroić.');
  });
});

describe('rysunek', () => {
  it('podpisy nie nachodzą na siebie ani nie wychodzą poza rysunek, na szerokim i na wąskim rysunku', () => {
    const p = projektStartowy();
    const belka: Projekt = { ...p, obciazenia: [...p.obciazenia, { id: 'P-2', nazwa: 'Druga siła', dzialanie: 'A', rodzaj: 'sila', x: 2.3, P: 15, mimosrod: 0 }, { id: 'M-1', nazwa: 'Moment', dzialanie: 'A', rodzaj: 'moment', x: 5.9, M: 20 }] };
    for (const [szerokosc, cel] of [[1000, 32], [330, 44]] as const) {
      const szer = (pole_: unknown, nazwa: string) => (pole_ ? 60 : 0) + nazwa.length * 7;
      const { podpisy } = ulozRysunek({ projekt: belka, szerokosc, rozmiar: 'duzy', cel, szerokoscPodpisu: szer });
      const ramki = podpisy.map((q) => ({ x1: q.x - szer(q.pole, q.nazwa) / 2, x2: q.x + szer(q.pole, q.nazwa) / 2, y1: q.y - cel / 2, y2: q.y + cel / 2 }));
      for (const [i, a] of ramki.entries()) {
        expect(a.x1).toBeGreaterThanOrEqual(-0.5);
        expect(a.x2).toBeLessThanOrEqual(szerokosc + 0.5);
        for (const b of ramki.slice(i + 1)) expect(a.x2 <= b.x1 + 0.5 || b.x2 <= a.x1 + 0.5 || a.y2 <= b.y1 + 0.5 || b.y2 <= a.y1 + 0.5).toBe(true);
      }
    }
  });
});

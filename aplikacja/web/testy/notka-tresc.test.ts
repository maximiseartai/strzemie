import { describe, expect, it } from 'vitest';
import { nowyProjekt, type Sprawdzenie } from '@strzemie/silnik';
import { kombinacje, miarodajne, skrotWarunkow, wniosek } from '../src/notka/tresc.ts';

const s = (id: string, nazwa: string, wytezenie: number, reszta: Partial<Sprawdzenie> = {}): Sprawdzenie => ({
  id, nazwa, grupa: 'nosnosc', punkt: '6.1', wartosc: wytezenie, granica: 1, warunek: 'max', jednostka: '', wytezenie, x: 3, opis: '',
  status: wytezenie > 1 ? 'przekroczone' : wytezenie > 0.9 ? 'blisko' : 'spelnione', ...reszta,
});
const brakSkrecania = s('skrecanie', 'Skręcanie', 0, { status: 'nieDotyczy', x: null });
const zapas = (mnoznik: number) => ({ mnoznik, przyczyna: 'zginanie' as const, x: 3 });

describe('wniosek na pierwszej stronie', () => {
  it('przy spełnionych warunkach mówi, co i gdzie wyczerpie nośność', () => {
    expect(wniosek({ sprawdzenia: [s('zginanie', 'Zginanie', 0.8), brakSkrecania], zapas: zapas(1.25) }))
      .toBe('Belka spełnia wszystkie sprawdzane warunki, a nośność wyczerpie się, gdy obciążenia obliczeniowe wzrosną 1,25 raza: zginanie w\u00a0x\u00a0=\u00a03,00\u202fm.');
  });
  it('przekroczone wymienia od nośności, choćby inny warunek był przekroczony mocniej, i pomija te, które nie dotyczą belki', () => {
    const otulina = s('otulina', 'Otulina', 2, { grupa: 'konstrukcja', x: null });
    const bezStrzemion = s('stopien', 'Najmniej strzemion', Number.POSITIVE_INFINITY, { grupa: 'konstrukcja', x: null });
    expect(wniosek({ sprawdzenia: [otulina, bezStrzemion, s('zginanie', 'Zginanie', 1.1, { x: null }), brakSkrecania], zapas: zapas(0.9) }))
      .toBe('Belka nie spełnia 3 z 3 sprawdzanych warunków: zginanie 110%, najmniej strzemion i otulina 200%.');
  });
  it('dla belki bez obciążeń nie podaje nieskończonego zapasu', () => {
    expect(wniosek({ sprawdzenia: [s('zginanie', 'Zginanie', 0)], zapas: zapas(Number.POSITIVE_INFINITY) })).not.toMatch(/∞|–|NaN|Infinity/);
  });
});

describe('skrót warunków', () => {
  const konstrukcja = { grupa: 'konstrukcja' } as const;
  const uzytkowalnosc = { grupa: 'uzytkowalnosc' } as const;
  const lista = [
    s('zginanie', 'Zginanie', 0.8), brakSkrecania,
    s('otulina', 'Otulina', 0.95, konstrukcja), s('odstep', 'Odstęp prętów', 1.3, konstrukcja),
    s('u1', 'Ugięcie, przęsło 1', 0.4, uzytkowalnosc), s('u2', 'Ugięcie, przęsło 2', 0.7, uzytkowalnosc),
    s('beton', 'Ściskanie betonu', 0, { ...uzytkowalnosc, status: 'nieDotyczy' }),
  ];
  it('zostawia brak skręcania, najgorsze przęsło i przekroczoną zasadę konstrukcyjną', () => {
    const { wiersze, konstrukcja: k, niepelny } = skrotWarunkow(lista);
    expect(wiersze.map((w) => [w.s.id, w.ile])).toEqual([['zginanie', 1], ['skrecanie', 1], ['u2', 2], ['odstep', 1]]);
    expect([k, niepelny]).toEqual([{ spelnione: 1, wszystkie: 2 }, true]);
  });
  it('miarodajne to najgorszy w nośności, najgorszy w użytkowalności i każdy przekroczony', () => {
    expect(miarodajne(lista)).toEqual(['zginanie', 'odstep', 'u2']);
  });
});

it('wzory kombinacji mają współczynniki z projektu, także zmienione', () => {
  const p = nowyProjekt();
  const wzor = (punkt: string, parametry: Partial<typeof p.parametry>) => kombinacje({ ...p, parametry: { ...p.parametry, ...parametry } }).find((k) => k.punkt === punkt)?.wzor;
  expect(wzor('6.10b', { ksi: 0.9 })).toContain('0{,}90 \\cdot 1{,}35\\,G');
  expect(wzor('6.10', { kombinacja: '6.10', gammaQ: 1.6 })).toContain('1{,}60\\,Q_1');
  expect(wzor('6.10a', { kombinacja: '6.10' })).toBeUndefined();
});

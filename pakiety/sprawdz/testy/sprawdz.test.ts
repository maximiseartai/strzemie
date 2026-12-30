import { describe, expect, it } from 'vitest';
import type { Uwaga } from '../src/index.ts';
import { razem, sprawdzPdf, szerokosc, tekst, wzor } from './pdf-na-wzor.ts';

const pewne = (u: Uwaga[]): string[] => u.filter((q) => q.pewna).map((q) => q.opis);

describe('rachunek', () => {
  it('pokazuje działanie, które nie daje zapisanego wyniku, i podaje właściwy', async () => {
    const r = await sprawdzPdf(tekst('F = 14,2 · 3,5 = 47,9 kN', 'G = 14,2 · 2,5 = 35,5 kN'));
    expect(r.policzonych).toBe(2);
    expect(pewne(r.uwagi)).toEqual(['14,2 * 3,5 = 47,9 kN | wychodzi 49.7']);
  });

  it.each([
    ['wynik zaokrąglony', 'F = 12,3 · 4,56 = 56,1 kN'],
    ['wynik z liczb przed zaokrągleniem', 'a = 0,33 · 2,17 = 0,723 m'],
    ['inna jednostka wyniku', 'M = 0,25 · 48,4 · 5,2 = 62920 Nm'],
    ['metry obok milimetrów', 'd = 0,55 - 30 - 8 - 20/2 = 0,502 m'],
    ['pominięty nawias w mianowniku', 'x = 12,6 / 1,8 · 2,5 = 2,8 m'],
    ['procent zapisany za wynikiem', 'u = 5730/200 = 28,65 mm (61,2%)'],
    ['średnice i rozstaw prętów', 'As = 12/150 + 16/300 = 14,24 cm2'],
    ['kąt w stopniach', 'V = 27,5 · sin(30) = 13,75 kN'],
  ])('milczy, gdy różnicę tłumaczy %s', async (_opis, wiersz) => {
    expect((await sprawdzPdf(tekst(wiersz))).uwagi).toEqual([]);
  });

  it('różnicę mniejszą niż pół procent chowa pod mniej pewne', async () => {
    const { uwagi } = await sprawdzPdf(tekst('F = 25,00 · 40,00 = 1003,00 kN', 'G = 25,00 · 20,00 = 500,00 kN'));
    expect(uwagi).toHaveLength(1);
    expect(uwagi[0]).toMatchObject({ pewna: false, watpliwosci: [expect.stringContaining('0,5%')] });
  });

  it('łączy wzór złamany na dwa wiersze', async () => {
    const zle = await sprawdzPdf(tekst('A = 1,2 · 3,4 + 5,6 · 7,8 +', '+ 2,5 · 4,0 = 51,76 m2', 'B = 1,0 · 2,0 + 3,0 · 4,0 + 5,0 · 6,0 = 44,0'));
    expect(pewne(zle.uwagi)).toEqual([expect.stringContaining('wychodzi 57.76')]);
  });

  it('ten sam błąd na trzech stronach to jedna uwaga z listą stron', async () => {
    const s = tekst('F = 14,2 · 3,5 = 47,9 kN');
    const { uwagi } = await sprawdzPdf(s, s, s);
    expect(uwagi.map((u) => u.strony)).toEqual([[1, 2, 3]]);
  });
});

describe('budowa wzoru z położenia znaków', () => {
  const ulamek = (wynik: string) => wzor(700, 'A = 0,26 · ', { nad: '2,6', pod: '500' }, ' · 1,2 · 0,45 = ', wynik);
  const dobry = wzor(600, 'B = 0,26 · ', { nad: '2,2', pod: '500' }, ' · 1,0 · 0,30 = 0,000343');

  it('ułamek z kreską liczy się jako dzielenie', async () => {
    expect((await sprawdzPdf(razem(ulamek('0,000730'), dobry))).uwagi).toEqual([]);
    expect(pewne((await sprawdzPdf(razem(ulamek('0,000930'), dobry))).uwagi)).toEqual([expect.stringMatching(/2,6\/500.*wychodzi 0\.00073008/)]);
  });

  it('wykładnik jest potęgą, a nie dalszą cyfrą', async () => {
    expect((await sprawdzPdf(wzor(700, 'W = 0,3 · 0,5', { gora: '2' }, ' / 6 = 0,0125 m'))).uwagi).toEqual([]);
  });

  it('LaTeX: wysoki nawias i pierwiastek z fontu CMEX wiszą pod linią pisma', async () => {
    const s = wzor(700, 'k = 1 + ');
    s.teksty.push({ t: '√', x: 112, y: 716, font: 'CMEX10', w: 12 }, { t: '200', x: 126, y: 709 }, { t: '450', x: 126, y: 692.5 }, { t: '= 1,667', x: 150, y: 700 });
    s.linie!.push([126, 703.2, 144, 703.2], [124, 720, 146, 720]);
    const r = await sprawdzPdf(s);
    expect(r.policzonych).toBe(1);
    expect(r.uwagi).toEqual([]);
  });

  it('Word: małe cyfry Cambria Math zapisane numerami glifów', async () => {
    // numery 2868 do 2877 to cyfry 0 do 9 pismem indeksów
    const cyfry = (t: string): string => [...t].map((z) => String.fromCodePoint(2868 + Number(z))).join('');
    const s = wzor(700, 'l = ', { nad: cyfry('16'), pod: cyfry('4'), r: 8.5 }, ' · 145 = 580 mm');
    expect(await sprawdzPdf(s)).toMatchObject({ policzonych: 1, uwagi: [] });
  });

  it('LibreOffice: minus z fontu OpenSymbol ma kod znaku sterującego', async () => {
    const s = wzor(700, 'M = 186,0');
    s.teksty.push({ t: '\u0012', x: 126, y: 700, font: 'OpenSymbol', w: 9 }, { t: '140,0 · 0,175 = 161,5 kNm', x: 137, y: 700 });
    expect(await sprawdzPdf(s)).toMatchObject({ policzonych: 1, uwagi: [] });
  });

  it('znak, którego font nie nazywa, zatrzymuje odczyt zamiast zniknąć', async () => {
    const s = wzor(700, 'a = max(7');
    s.teksty.push({ t: '\u0014', x: 122, y: 700, w: 6 }, { t: '; 80) = 84 mm', x: 129, y: 700 });
    expect(await sprawdzPdf(s)).toMatchObject({ policzonych: 0, uwagi: [] });
  });

  it('tekst drukowany na zakładkę nie dokłada cyfr', async () => {
    // „= 6,4” i „4 mm”: obie czwórki leżą w tym samym miejscu
    const s = wzor(700, 'w = 1600/250 = 6,4');
    s.teksty.push({ t: '4 mm', x: 72 + szerokosc('w = 1600/250 = 6,'), y: 700 });
    expect(await sprawdzPdf(s)).toMatchObject({ policzonych: 1, uwagi: [] });
  });

  it('pionowa linia tabeli rozdziela komórki', async () => {
    const s = wzor(700, 'P = 3,14 · 20,0 =');
    s.teksty.push({ t: '25,0', x: 200, y: 700 });
    s.linie!.push([190, 690, 190, 715]);
    expect((await sprawdzPdf(s)).uwagi).toEqual([]);
  });

  it('wzór, który ani razu się nie zgodził, jest mniej pewny', async () => {
    const { uwagi } = await sprawdzPdf(ulamek('0,000930'));
    expect(uwagi).toHaveLength(1);
    expect(uwagi[0]).toMatchObject({ pewna: false, watpliwosci: [expect.stringContaining('o tej budowie')] });
  });
});

describe('przepisana liczba', () => {
  it('jedna inna cyfra pod tą samą literą', async () => {
    const { uwagi } = await sprawdzPdf(tekst('f = 500,00 / 1,15 = 434,78 MPa', 'F = A · f = 5,03 · 437,78 = 2202,0'));
    expect(uwagi).toMatchObject([{ rodzaj: 'przepisana', pewna: true, opis: expect.stringContaining('f 437,78 | było 434,78') }]);
  });
  it('zupełnie inna liczba pod tą samą literą to nowe znaczenie', async () => {
    expect((await sprawdzPdf(tekst('d = 250,0 - 35,5 = 214,5 mm', 'z = 0,9 · d = 0,9 · 462,0 = 415,8 mm'))).uwagi).toEqual([]);
  });
});

describe('wzór z normy', () => {
  const norma = async (...w: string[]): Promise<string[]> => (await sprawdzPdf(tekst(...w))).uwagi.filter((u) => u.rodzaj === 'norma').map((u) => u.opis);

  it('A_s,min: w mianowniku f_yk, a nie f_yd (9.1N)', async () => {
    expect(await norma('A = 0,26 · 2,6 / 434,78 · 1,0 · 0,45 = 0,000700')).toEqual([expect.stringContaining('powinno być f_yk = 500')]);
    expect(await norma('A = 0,26 · 2,6 / 500 · 1,0 · 0,45 = 0,000608')).toEqual([]);
  });
  it('0,26 jako wysokość użyteczna to nie wzór na A_s,min', async () => {
    expect(await norma('A = 1,0 · 0,26 · 20,0 / 434,78 · 0,05 = 0,000598')).toEqual([]);
  });
  it('V_Rd,c: k z tego samego d, które stoi dalej (6.2.a)', async () => {
    // k = 1 + √(200/450) = 1,667
    const v = (k: string): string => `V = 0,12 · ${k} · (100 · 0,0085 · 25)^(1/3) · 0,30 · 0,45`;
    expect(await norma(`${v('1,667')} = 0,0748`)).toEqual([]);
    expect(await norma(`${v('1,756')} = 0,0788`)).toEqual([expect.stringContaining('powinno być 1,667 przy d = 450 mm')]);
  });
  it('f_bd: f_ctd z f_ctk,0,05, a nie z f_ctm (8.2)', async () => {
    // C30/37: f_ctm = 2,9, f_ctk,0,05 = 2,0, więc f_ctd = 1,33 MPa
    expect(await norma('Beton C30/37', 'f = 2,25 · 1,0 · 1,0 · 1,33 = 2,99 MPa')).toEqual([]);
    expect(await norma('Beton C30/37', 'f = 2,25 · 1,0 · 1,0 · 1,93 = 4,34 MPa')).toEqual([expect.stringContaining('1,33 z f_ctk,0,05 = 2')]);
  });
});

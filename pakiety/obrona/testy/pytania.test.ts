import { KLIMAT_NA_POCZATEK } from '@strzemie/edycja/klimat';
import { uporzadkuj } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';
import { ocen, odpowiedzSlownie, opcje, wlasciwyNr, zadajPytania, type Odpowiedz, type Pytanie } from '../src/index.ts';

const RAMA = zbudujZaczatek('projekt');

const PYTANIA = zadajPytania(RAMA);

const pytanie = (id: string): Pytanie => PYTANIA.find((p) => p.id === id)!;

function odpowiedz<R extends Odpowiedz['rodzaj']>(id: string, rodzaj: R): Extract<Odpowiedz, { rodzaj: R }> {
  const { odpowiedz: o } = pytanie(id);

  if (o.rodzaj !== rodzaj) throw new Error(`${id}: ${o.rodzaj}`);

  return o as Extract<Odpowiedz, { rodzaj: R }>;
}

describe('pytania o ramę z projektu', () => {
  it('jest ich co najmniej dwadzieścia, a co najmniej osiem pyta, co się zmieni', () => {
    expect(PYTANIA.length).toBeGreaterThanOrEqual(20);
    expect(PYTANIA.filter((p) => p.zmiana !== null).length).toBeGreaterThanOrEqual(8);
    expect(new Set(PYTANIA.map((p) => p.id)).size).toBe(PYTANIA.length);
    expect(new Set(PYTANIA.map((p) => p.element))).toEqual(new Set(['rygiel', 'slup', 'stopa']));
  });

  it('o śnieg pyta tylko wtedy, gdy program sam go policzył', () => {
    const zeSniegiem = zadajPytania({ ...RAMA, klimat: KLIMAT_NA_POCZATEK }).filter((p) => p.element === 'snieg');

    expect(PYTANIA.some((p) => p.element === 'snieg')).toBe(false);
    expect(zeSniegiem.map((p) => p.tresc.tekst)).toEqual(['Skąd wzięło się 0,8 w obciążeniu śniegiem?']);
    expect(odpowiedzSlownie(zeSniegiem[0]!.odpowiedz)).toBe('0,8 to współczynnik kształtu dachu.');
  });
});

describe('odpowiedzi zgadzają się ze wzorami', () => {
  it('strzemiona co 100 zamiast co 250 mm: nośność rośnie 2,5 raza, 6.2.3(3) (6.8)', () => {
    const { przed, po } = odpowiedz('rygiel-strzemiona', 'zmiana');

    expect(po.wartosc / przed.wartosc).toBeCloseTo(250 / 100, 6);
  });

  it('wyższy rygiel z tymi samymi prętami: nośność rośnie jak ramię sił, 6.1', () => {
    const { przed, opcje: warianty } = odpowiedz('rygiel-co-pomoze', 'najwieksza');
    const [As, fyd, b, fcd] = [4 * Math.PI * 100, 500 / 1.15, 350, 30 / 1.4];
    const ramie = (h: number): number => h - 25 - 8 - 10 - (As * fyd) / (2 * b * fcd);

    expect(warianty[1]!.ile.wartosc / przed!.wartosc / (ramie(700) / ramie(600))).toBeCloseTo(1, 1);
    expect(warianty[2]!.ile.wartosc).toBeGreaterThan(warianty[1]!.ile.wartosc);
  });

  it('najmniejsze zbrojenie rygla to 0,26·f_ctm/f_yk·b·d, 9.2.1.1(1)', () => {
    const [b, d, fctm] = [350, 600 - 25 - 8 - 10, 0.3 * 30 ** (2 / 3)];

    expect(odpowiedz('rygiel-minimum', 'liczba').wlasciwa.wartosc).toBeCloseTo((0.26 * fctm * b * d) / 500, 3);
  });

  it('cieńsze pręty: zakotwienie zmienia się jak średnica razy naprężenie, 8.4.3(2) (8.3)', () => {
    const { przed, po } = odpowiedz('rygiel-zakotwienie', 'zmiana');
    const [stare, nowe] = [4 * 20 ** 2, 6 * 16 ** 2];

    expect(po.wartosc / przed.wartosc).toBeCloseTo((16 / 20) * (stare / nowe), 2);
  });

  it('rozstaw strzemion słupa to najmniejsza z trzech: 20 średnic, bok i 400 mm, 9.5.3(3)', () => {
    const { przed, po } = odpowiedz('slup-strzemiona', 'zmiana');

    expect([przed.wartosc, po.wartosc]).toEqual([Math.min(20 * 20, 350, 400), Math.min(20 * 16, 350, 400)]);
  });

  it('smukłość to długość wyboczeniowa przez h/√12', () => {
    const { lewa } = odpowiedz('slup-drugi-rzad', 'porownanie');

    expect(lewa.wartosc).toBeCloseTo((1000 * odpowiedz('slup-l0', 'liczba').wlasciwa.wartosc) / (450 / Math.sqrt(12)), 6);
  });
});

const zla = (p: Pytanie): number => (p.odpowiedz.rodzaj === 'liczba' ? 0 : (wlasciwyNr(p.odpowiedz) + 1) % opcje(p.odpowiedz).length);

describe('ocena odpowiedzi', () => {
  it('dobra jest dobra, a zła mówi, jaka jest właściwa, dlaczego i gdzie to stoi', () => {
    for (const p of PYTANIA) {
      const { odpowiedz: o } = p;
      const dobrze = ocen(p, o.rodzaj === 'liczba' ? { rodzaj: 'liczba', wartosc: o.wlasciwa.wartosc } : { rodzaj: 'wybor', nr: wlasciwyNr(o) });
      const zle = ocen(p, o.rodzaj === 'liczba' ? { rodzaj: 'liczba', wartosc: 2 * o.wlasciwa.wartosc } : { rodzaj: 'wybor', nr: zla(p) });

      expect(dobrze.wynik, p.id).toBe('dobrze');
      expect(zle, p.id).toMatchObject({ wynik: 'zle', odpowiedz: odpowiedzSlownie(o), miejsce: (o.rodzaj === 'zmiana' ? o.przed : p.krok).miejsce });
      expect(zle.dlaczego.length, p.id).toBeGreaterThan(10);

      if (o.rodzaj === 'liczba') expect(p.krok.tekst, `${p.id}: krok kończy się tą samą liczbą`).toBe(o.wlasciwa.tekst);
    }
  });

  it('zaokrąglenie uchodzi, a pomyłka do 10% jest „blisko”', () => {
    const p = pytanie('slup-l0');
    const { wartosc } = odpowiedz('slup-l0', 'liczba').wlasciwa;

    expect([1, 1.02, 1.08, 1.3].map((razy) => ocen(p, { rodzaj: 'liczba', wartosc: razy * wartosc }).wynik)).toEqual(['dobrze', 'dobrze', 'blisko', 'zle']);
    expect(ocen(p, { rodzaj: 'nieWiem' })).toMatchObject({ wynik: 'nieWiem', odpowiedz: odpowiedzSlownie(p.odpowiedz) });
  });
});

const calyTekst = (p: Pytanie): string => [p.tresc.tekst, ...opcje(p.odpowiedz), odpowiedzSlownie(p.odpowiedz), p.krok.opis, p.krok.zrodlo, p.zmiana?.powod.tekst ?? ''].join(' ');

describe('losowe ramy', () => {
  it.each([1, 2, 5, 8])('rama %d: każda odpowiedź istnieje, ma źródło i wychodzi tak samo policzona od nowa', (ziarno) => {
    const u: Uklad = uporzadkuj(losowaRama(ziarno, {}));
    const przed = JSON.stringify(u);
    const pytania = zadajPytania(u);
    const odNowa = zadajPytania(structuredClone(u));

    expect(JSON.stringify(u)).toBe(przed);
    expect(pytania.length).toBeGreaterThan(10);
    expect(odNowa.map(calyTekst)).toEqual(pytania.map(calyTekst));

    for (const p of pytania) {
      const lista = opcje(p.odpowiedz);

      expect(calyTekst(p), p.id).not.toMatch(/NaN|undefined|Infinity|źródło nieznane/);
      expect(new Set(lista).size, p.id).toBe(lista.length);

      if (p.odpowiedz.rodzaj !== 'liczba') expect(lista[wlasciwyNr(p.odpowiedz)], p.id).toBeDefined();
    }
  });
});

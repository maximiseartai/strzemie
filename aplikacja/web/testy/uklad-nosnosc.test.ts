import { describe, expect, it } from 'vitest';
import { nosnoscRamy, stalaNosnosc, type NosnoscRamy } from '@strzemie/metody';
import type { PrzekrojUkladu, Uklad } from '@strzemie/uklady';
import { p, policz, uklad, UTWIERDZENIE, w } from '../../../pakiety/uklady/testy/pomoc.ts';
import { PIERWSZA } from '../src/kamera/rzut.ts';
import { ustawProfil } from '@strzemie/edycja/uklad';
import { ksztaltMechanizmu, momentyPrzekrojow, policzNosnosc, przegubyNaRysunku, wierszePrzegubow, zalozeniaNosnosci, zdanieMechanizmu, zdanieNosnosci } from '../src/uklad/nosnosc-ramy.ts';
import { obwiednie } from '../src/uklad/obwiednia.ts';
import { PARAMETRY_RAMY, ramaProjektu } from '@strzemie/edycja/rama-projektu';
import { kolkaPrzegubow, sciezkaRuchu } from '../src/uklad/RuchRamy.tsx';
import { jestObliczona, widziany, wynikRamy } from '../src/uklad/wynik.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

const portal = (H: number, V: number): Uklad => uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('DC', 'D', 'C')],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: H, pochylenie: 90 }, { rodzaj: 'sila', prety: ['BC'], x: 3, P: V }],
});

function zniszczona(u: Uklad, M = 60): NosnoscRamy {
  const n = nosnoscRamy(policz(u), u.prety.map(() => stalaNosnosc(M)));

  if (!n.ok) throw new Error(n.powod);

  return n.wynik;
}

const nazwa = (s: PrzekrojUkladu): string => s.id;

const BEZ_WPISANYCH = { momenty: {}, gatunek: '235' } as const;

describe('mechanizm słowami', () => {
  it.each([
    [10, 100, /^Mechanizm belkowy: łamie się rygiel BC, a węzły stoją w miejscu\. Powstają 3 przeguby\.$/], [100, 20, /^Mechanizm przechyłowy: rama kładzie się na bok/],
    [100, 100, /^Mechanizm złożony: .* łamie się rygiel BC\. Powstają 4 przeguby\.$/],
  ])('H = %d kN, V = %d kN', (H, V, zdanie) => {
    const u = portal(H, V);

    expect(zdanieMechanizmu(u, zniszczona(u))).toMatch(zdanie);
  });

  it('mnożnik mniejszy od 1 mówi, przy jakiej części obciążeń rama się zawali', () => {
    expect(zdanieNosnosci({ mnoznik: 0.8 })).toBe('Rama zawali się już przy 80% tych obciążeń');
    expect(zdanieNosnosci({ mnoznik: 3 })).toBe('Rama zawali się, gdy wszystkie obciążenia wzrosną 3 razy');
  });

  it('przegub ma swoje miejsce i moment', () => {
    const u = portal(10, 100);

    expect(wierszePrzegubow(u, zniszczona(u)).map((q) => [q.gdzie.replaceAll(/\s/g, ' '), q.M])).toEqual([['Węzeł B, słup AB', 60], ['Rygiel BC, 3,00 m od węzła B', 60], ['Węzeł C, rygiel BC', 60]]);
  });
});

const ileKolek = (d: string): number => d.split('M').length - 1;

describe('ruch mechanizmu na rysunku', () => {
  const u = portal(100, 20);
  const n = zniszczona(u);
  const ksztalt = ksztaltMechanizmu(u, n);

  it('utwierdzone stopy stoją, a rygiel jedzie w stronę siły, najdalej o 1', () => {
    expect([ksztalt[0]!.d[0], ksztalt[0]!.d[1], ksztalt[2]!.d[0]].map((v) => v! + 0)).toEqual([0, 0, 0]);
    expect(ksztalt[1]!.d[0]).toBeCloseTo(1, 9);
    expect(Math.abs(ksztalt[1]!.d[1]!)).toBeLessThan(1e-9);
  });

  it('siła w dół łamie rygiel w dół', () => {
    const belkowy = ksztaltMechanizmu(portal(10, 100), zniszczona(portal(10, 100)))[1]!;
    const srodek = belkowy.t.findIndex((t) => Math.abs(t - 0.5) < 1e-6);

    expect(belkowy.d[3 * srodek + 1]).toBeCloseTo(-1, 9);
  });

  it('kółka przegubów jadą razem z prętami', () => {
    const k = { ...PIERWSZA, s: 100, srodek: { x: 0, y: 0, z: 0 }, cx: 0, cy: 0 };
    const przeguby = przegubyNaRysunku(u, n);

    expect(ileKolek(kolkaPrzegubow(u, k, ksztalt, przeguby, 0))).toBe(n.mechanizm.przeguby.length);
    expect(kolkaPrzegubow(u, k, ksztalt, przeguby, 0.5)).not.toBe(kolkaPrzegubow(u, k, ksztalt, przeguby, 0));
    expect(sciezkaRuchu(u, k, ksztalt, 0)).not.toContain('NaN');
  });
});

describe('skąd jest moment, który przenosi przekrój', () => {
  it('profil: W_pl razy f_y, a wyższy gatunek daje proporcjonalnie więcej', () => {
    const u = zbudujZaczatek('rama');
    const stalowa = ustawProfil(u, new Set(u.prety.map((q) => q.id)), 'IPE 300');
    const [s235] = momentyPrzekrojow(stalowa, BEZ_WPISANYCH, nazwa);
    const [s355] = momentyPrzekrojow(stalowa, { ...BEZ_WPISANYCH, gatunek: '355' }, nazwa);

    expect(s235).toMatchObject({ skad: 'profil', M: expect.closeTo((628.4 * 235) / 1000, 0) });
    expect(s355!.M / s235!.M).toBeCloseTo(355 / 235, 9);
  });

  it('żelbet bez zbrojenia: po 1% z obu stron, a wpisany moment wygrywa', () => {
    const u = zbudujZaczatek('rama');
    const [slup] = momentyPrzekrojow(u, BEZ_WPISANYCH, nazwa);
    const [d, fcd, As] = [450, 30 / 1.4, 0.01 * 300 * 450];
    const sila = (As * 500) / 1.15;

    expect(slup).toMatchObject({ skad: 'zalozenie', M: expect.closeTo((sila * (d - sila / (2 * 300 * fcd))) / 1e6, 6) });
    expect(momentyPrzekrojow(u, { ...BEZ_WPISANYCH, momenty: { [slup!.przekroj]: 77 } }, nazwa)[0]).toMatchObject({ skad: 'wpisany', M: 77 });
  });
});

describe('rama na ekranie', () => {
  it('rama z projektu: najgorsza kombinacja z nazwą, a założenia mówią o obrocie przekroju', () => {
    const u = ramaProjektu(Object.fromEntries(PARAMETRY_RAMY.map((v) => [v.klucz, Number(v.start)])));
    const widok = widziany(u, wynikRamy(u), 'obwiednia', obwiednie(u, 'sgn'));

    if (!jestObliczona(widok)) throw new Error('Rama się nie policzyła.');
    const { wynik, kombinacja } = policzNosnosc(u, widok, momentyPrzekrojow(u, BEZ_WPISANYCH, nazwa));

    expect(wynik.ok && wynik.wynik.mnoznik).toBeGreaterThan(1);
    expect(kombinacja).toContain('STA');
    expect(zalozeniaNosnosci(u, 12).join(' ')).toMatch(/Mnożnik krytyczny tej ramy to 12, .* co najmniej 15 .* 5\.6\.3/);
    expect(zalozeniaNosnosci(u, 40).join(' ')).not.toContain('Mnożnik krytyczny');
  });
});

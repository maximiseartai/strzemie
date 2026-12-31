import { describe, expect, it } from 'vitest';
import { osOdksztalcona, statecznoscRamy, type StatecznoscRamy, type Uklad } from '@strzemie/uklady';
import { losowaRama } from '../../../pakiety/uklady/testy/losowa-rama.ts';
import { p, policz, uklad, UTWIERDZENIE, w } from '../../../pakiety/uklady/testy/pomoc.ts';
import { PIERWSZA } from '../src/kamera/rzut.ts';
import { uporzadkuj } from '@strzemie/edycja/uklad';
import { obwiednie } from '../src/uklad/obwiednia.ts';
import { CZESCI_RUCHU, rownomiernie, sciezkaRuchu } from '../src/uklad/RuchRamy.tsx';
import { policzWyboczenie, razySlownie, wierszeWyboczenia, zalozeniaWyboczenia, zdanieDrugiegoRzedu, zdanieKratownicy, zdanieWyboczenia } from '@strzemie/edycja/wyboczenie';
import { jestObliczona, widziany, wynikRamy } from '../src/uklad/wynik.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

const EI = 10_000;

const wspornik = (P: number): Uklad => uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 5)], prety: [p('AB', 'A', 'B')], typy: [{ EI }], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P }] });

function stoi(u: Uklad): StatecznoscRamy {
  const s = statecznoscRamy(policz(u));

  if (!s.ok) throw new Error(s.uwagi[0]!.tresc);

  return s.wynik;
}

function naEkranie(u: Uklad) {
  const widok = widziany(u, wynikRamy(u), u.obwiednia ? 'obwiednia' : 'razem', u.obwiednia ? obwiednie(u, 'sgn') : null);

  if (!jestObliczona(widok)) throw new Error('Rama się nie policzyła.');

  return policzWyboczenie(u, widok);
}

const EULER_WSPORNIKA = (Math.PI ** 2 * EI) / (4 * 25);

describe('zdania o wyboczeniu', () => {
  it('liczba całkowita ma „razy”, a ułamek „raza”', () => {
    expect([5, 5.5, 12.34, 20].map(razySlownie)).toEqual(['5 razy', '5,5 raza', '12,3 raza', '20 razy']);
  });

  it.each([
    [EULER_WSPORNIKA / 500, 'wzrosną 500 razy', /o mniej niż 1%/],
    [EULER_WSPORNIKA / 20, 'wzrosną 20 razy', /^Drugiego rzędu nie trzeba liczyć\. .* o około 5%/],
    [EULER_WSPORNIKA / 5, 'wzrosną 5 razy', /^Trzeba uwzględnić drugi rząd\. .* o około 25%/],
    [EULER_WSPORNIKA / 2.5, 'wzrosną 2,5 raza', /^Drugi rząd trzeba policzyć dokładnie/],
    [EULER_WSPORNIKA / 0.8, 'już przy 80% tych obciążeń', /^Pogrub/],
  ])('wspornik ściskany %d kN', (P, tytul, drugiRzad) => {
    const s = stoi(wspornik(P));

    expect(zdanieWyboczenia(wspornik(P), s)).toContain(tytul);
    expect(zdanieDrugiegoRzedu(s)).toMatch(drugiRzad);
  });

  it('żelbet ma inną granicę niż stal i mówi o rysach, a stal nie', () => {
    const [stal, zelbet] = [stoi(wspornik(EULER_WSPORNIKA / 20)), { ...stoi(wspornik(EULER_WSPORNIKA / 20)), zelbet: true }];

    expect(zdanieDrugiegoRzedu(stal)).toContain('PN-EN 1993-1-1:2006, 5.2.1(3)');
    expect(zdanieDrugiegoRzedu(zelbet)).toContain('PN-EN 1992-1-1:2008, 5.8.2(6)');
    expect(zalozeniaWyboczenia(wspornik(1), stal).join(' ')).not.toContain('zarysowane');
    expect(zalozeniaWyboczenia(wspornik(1), zelbet).join(' ')).toContain('zarysowane');
  });
});

describe('wyboczenie na ekranie ramy', () => {
  it('wiersz na każdy ściskany słup, długość wspornika to 2L', () => {
    expect(wierszeWyboczenia(wspornik(10), stoi(wspornik(10)))).toEqual([{ klucz: 'AB', nazwa: 'Słup AB', N: expect.closeTo(10, 9), Nkr: expect.closeTo(EULER_WSPORNIKA, 5), L: 5, l0: expect.closeTo(10, 6), decyduje: true }]);
  });

  it('rama z obwiednią bierze najgorszą kombinację i nazywa ją, a bez obwiedni mówi, że nie ma współczynników', () => {
    const u = uporzadkuj(losowaRama(4, {}));
    const [zObwiednia, bez] = [naEkranie(u), naEkranie(zbudujZaczatek('rama'))];

    expect(zObwiednia.kombinacja).toContain('STA');
    expect(bez.kombinacja).toBeNull();
    expect(zalozeniaWyboczenia(zbudujZaczatek('rama'), { zelbet: true }).at(-1)).toContain('bez współczynników');
  });

  it('rama w 3D: wszystkie cztery słupy wyboczają się razem, więc żaden nie stoi w nawiasie', () => {
    const u = zbudujZaczatek('rama3d');
    const { wynik } = naEkranie(u);

    expect(wynik.ok && wierszeWyboczenia(u, wynik.wynik).map((v) => v.decyduje)).toEqual([true, true, true, true]);
  });

  it('kratownica pokazuje najbardziej ściskane pręty, bo słupów nie ma', () => {
    const u = zbudujZaczatek('kratownica');
    const { wynik } = naEkranie(u);

    if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);
    const wiersze = wierszeWyboczenia(u, wynik.wynik);

    expect(wiersze.length).toBeGreaterThan(1);
    expect(zdanieWyboczenia(u, wynik.wynik)).toMatch(/^Kratownica/);
    expect(zdanieKratownicy(wynik.wynik)).toMatch(/^Zaczyna się w prętach AH i GN\./);
    expect(wiersze.map((v) => v.N)).toEqual(wiersze.map((v) => v.N).toSorted((a, b) => b - a));
  });

  it('postać na rysunku: utwierdzony dół stoi, a góra wspornika wychyla się najdalej', () => {
    const u = wspornik(10);
    const { postac } = stoi(u);
    const ksztalt = [rownomiernie(osOdksztalcona(postac.wynik, postac.stan, 0, CZESCI_RUCHU).map((v) => v / 1000))];
    const punkty = sciezkaRuchu(u, { ...PIERWSZA, s: 100, srodek: { x: 0, y: 0, z: 0 }, cx: 0, cy: 0 }, ksztalt, 0.5).slice(1).split('L').map((q) => q.split(' ').map(Number));

    expect(punkty).toHaveLength(CZESCI_RUCHU + 1);
    expect(punkty[0]).toEqual([0, 0]);
    expect(Math.abs(punkty.at(-1)![0]!)).toBeCloseTo(50, 0);
    expect(punkty[12]![0]! / punkty.at(-1)![0]!).toBeCloseTo(1 - Math.cos(Math.PI / 4), 2);
  });
});

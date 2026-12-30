/** To, co czyta ekran: jednostki, kombinacje, wykresy i linia ugięcia w przestrzeni. */
import { expect, it } from 'vitest';
import { osOdksztalcona, policzUklad, reakcjaWezla, ruchWezla, skrajne, stanKombinacji, stanTeraz, wykresPreta, zbudujGotowy } from '../src/index.ts';
import { EI, p, stoi, uklad, UTWIERDZENIE, w } from './pomoc.ts';

const wspornik = () => stoi(uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 4)], prety: [p('1', 'A', 'B')],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 10 }, { rodzaj: 'silaWezla', wezel: 'B', P: 10, pochylenie: 90, przypadek: 'W' }],
  reszta: { kombinacje: [{ id: 'k', nazwa: 'Obliczeniowa', mnozniki: { P: 1.35, W: 1.5 } }] },
}));

it('przesunięcia w mm, obroty w mrad, reakcje w osiach globalnych', () => {
  const { wynik, stan } = wspornik();
  const [B, L] = [ruchWezla(stan, 1), 5];
  // Siła pionowa zgina pręt częścią prostopadłą do niego, 3/5, a pozioma 4/5.
  const prostopadle = ((10 * (3 / 5) + 10 * (4 / 5)) * L ** 3) / (3 * EI);
  expect(Math.hypot(...B.przesuniecie)).toBeCloseTo(1000 * prostopadle, 3);
  expect(B.obrot[2]).toBeCloseTo((-1000 * (14 * L ** 2)) / (2 * EI), 3);
  expect(reakcjaWezla(stan, 0).sila).toEqual([expect.closeTo(-10, 6), expect.closeTo(10, 6), 0]);
  expect(reakcjaWezla(stan, 0).moment[2]).toBeCloseTo(10 * 3 + 10 * 4, 6);
  expect(wynik.uwagi).toEqual([]);
});

it('kombinacja z dokumentu to suma przypadków z mnożnikami', () => {
  const { wynik } = wspornik();
  expect(reakcjaWezla(stanKombinacji(wynik, 'k'), 0).sila).toEqual([expect.closeTo(-15, 6), expect.closeTo(13.5, 6), 0]);
});

it('linia ugięcia w przestrzeni zaczyna się i kończy w węzłach, a wykres trafia w wartości skrajne', () => {
  const wynik = policzUklad(zbudujGotowy('ramaWielopietrowa', { ramy: 2 }));
  if (!wynik.ok) throw new Error();
  const stan = stanTeraz(wynik);
  wynik.model.prety.forEach((q, nr) => {
    const linia = osOdksztalcona(wynik, stan, nr);
    [q.od, q.do].forEach((v, k) => ruchWezla(stan, v).przesuniecie.forEach((d, i) => expect(linia[(k ? linia.length - 3 : 0) + i]).toBeCloseTo(d, 3)));
    const M = wykresPreta(wynik, stan, nr, 200).sily.M;
    const { min, max } = skrajne(wynik, stan, nr, 'M');
    expect(Math.max(...M)).toBeCloseTo(max.wartosc, 1);
    expect(max.wartosc).toBeGreaterThanOrEqual(Math.max(...M) - 1e-9);
    expect(min.wartosc).toBeLessThanOrEqual(Math.min(...M) + 1e-9);
  });
});

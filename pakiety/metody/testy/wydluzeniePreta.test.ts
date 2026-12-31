import { expect, it } from 'vitest';
import { p, PRZEGUB, uklad, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { policzUklad } from '@strzemie/uklady';
import { odPrzyczyn, przygotujPrzemieszczenie, ruchPunktu, wedlugPrzyczyn, wPunkcie, wydluzeniePretaOkraglego } from '../src/index.ts';

it('36 kN w pręcie ⌀12 długości 3 m, E = 200 GPa: σ = 318,3 MPa, wydłużenie 4,775 mm', () => {
  const { poleCm2, naprezenieMPa, wydluzenieMm } = wydluzeniePretaOkraglego({ NkN: 36, dlugoscM: 3, srednicaMm: 12, EGPa: 200 });

  expect(poleCm2).toBeCloseTo(Math.PI * 0.36, 9);
  expect(naprezenieMPa).toBeCloseTo(318.31, 2);
  expect(wydluzenieMm).toBeCloseTo(4.7746, 3);
});

it('kratownica z trzech prętów: węzeł na wałku odsuwa się dokładnie o wydłużenie dolnego pręta', () => {
  const EA = (200e6 * Math.PI * 0.012 ** 2) / 4;
  const osiowa = { praca: 'osiowa' as const };

  const trojkat = uklad({
    typy: [{ EA }], wezly: [w('A', 0, 0, PRZEGUB), w('B', 3, 0, WALEK), w('C', 1.5, 2)], prety: [p('AB', 'A', 'B', osiowa), p('AC', 'A', 'C', osiowa), p('BC', 'B', 'C', osiowa)], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'C', P: 40 }],
  });

  const wynik = policzUklad(wedlugPrzyczyn(trojkat));
  const zadanie = przygotujPrzemieszczenie(trojkat, { wezel: 'B' });

  if (!wynik.ok || !zadanie.ok) throw new Error('kratownica ma stać');

  const NkN = wPunkcie(odPrzyczyn(wynik, ['sily']), 0, 'N', 0);

  expect(NkN).toBeCloseTo((20 * 1.5) / 2, 6);
  expect(wydluzeniePretaOkraglego({ NkN, dlugoscM: 3, srednicaMm: 12, EGPa: 200 }).wydluzenieMm).toBeCloseTo(1000 * ruchPunktu(zadanie, ['sily'], 'poziomo'), 6);
});

import { deflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { nowyProjekt, projektStartowy } from '@strzemie/silnik';
import { koduj, odkoduj } from '@strzemie/edycja/kod';

it('oddaje te same dane i używa tylko znaków, które wolno mieć w adresie', async () => {
  const dane = [nowyProjekt(), projektStartowy(), { nazwa: 'Żebro „A” ≥ 5 m 🏗', puste: null, tekst: 'x'.repeat(20_000) }];
  for (const d of dane) {
    const kod = await koduj(d);
    expect(kod).toMatch(/^[\w-]+$/);
    expect(await odkoduj(kod)).toEqual(d);
  }
});

it('ucięty kod odrzuca, a z jednym zmienionym znakiem nigdy nie oddaje innej belki', async () => {
  const belka = projektStartowy();
  const kod = await koduj(belka);
  let odrzucone = 0;
  for (let i = 0; i < kod.length; i++) {
    await expect(odkoduj(kod.slice(0, i)), `ucięty po ${i}`).rejects.toThrow();
    const zmieniony = kod.slice(0, i) + (kod[i] === 'A' ? 'B' : 'A') + kod.slice(i + 1);
    // Ostatni znak base64 ma bity, które nic nie znaczą, więc jego zmiana może oddać tę samą belkę.
    const wynik = await odkoduj(zmieniony).catch(() => { odrzucone++; return belka; });
    expect(wynik, `zmieniony znak ${i}`).toEqual(belka);
  }
  expect(odrzucone).toBeGreaterThanOrEqual(kod.length - 1);
});

it('nie rozpakowuje kodu, który rozwija się ponad 1 MB', async () => {
  const bomba = deflateSync(JSON.stringify('x'.repeat(50 * 1024 * 1024))).toString('base64url');
  expect(bomba.length).toBeLessThan(80_000);
  await expect(odkoduj(bomba)).rejects.toThrow('za duże');
});

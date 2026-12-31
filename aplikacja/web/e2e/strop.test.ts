import { GOTOWE_STROPY, ZAWARTOSC_STROPU, type GotowyStrop } from '@strzemie/silnik';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { pl, policz, procent, sprawdzenie } from './silnik.ts';
import { dane, expect, otworzGrupe, test, wpisz, zapisana } from './zaplecze.ts';

const NAZWA: Record<GotowyStrop, string> = { mieszkanie: 'Mieszkanie', biuro: 'Biuro', garaz: 'Garaż', dach: 'Dach' };
/** Belka zbiera z pasma tej szerokości, m. */
const PASMO = 5;

test('każdy z gotowych stropów i zmieniona warstwa dają obciążenie policzone z warstw', async ({ page, serwer }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  // Lżejsza belka nie pęka pod żadnym stropem. Pytanie „gdzie pęknie?” zamknęłoby na telefonie grupę, w której pracuje test.
  await wpisz(dane(page).getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '1');
  await dane(page).getByRole('button', { name: 'Dodaj: Strop' }).click();
  const strop = (stale: number, uzytkowe: number) => dane(page).getByRole('button', { name: `Strop, stałe i użytkowe: ${pl(stale, 1)} + ${pl(uzytkowe, 1)} kN/m` });
  let stale = 0;
  let uzytkowe = 0;
  for (const g of GOTOWE_STROPY) {
    const { warstwy, q, scianki } = ZAWARTOSC_STROPU[g];
    stale = PASMO * warstwy.reduce((suma, w) => suma + ('g' in w ? w.g : (w.grubosc / 1000) * w.ciezar), 0);
    uzytkowe = PASMO * (q + scianki);
    await dane(page).getByRole('group', { name: 'Gotowy strop' }).getByRole('button', { name: NAZWA[g] }).click();
    await expect(strop(stale, uzytkowe)).toBeVisible();
  }
  // Ostatni jest dach: jastrych 40 mm po 21 kN/m³ zmieniamy na 100 mm.
  await dane(page).getByRole('button', { name: /^Warstwy/ }).click();
  await wpisz(dane(page).getByRole('textbox', { name: 'Jastrych, grubość, mm' }), '100');
  await expect(strop(stale + PASMO * 0.06 * 21, uzytkowe)).toBeVisible();
  expect(await bledyOdstepow(page)).toEqual([]);

  const belka = await zapisana(page, serwer);
  expect(belka.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? o.q1 : o.id))).toEqual([expect.closeTo(stale + 6.3, 9), expect.closeTo(uzytkowe, 9), 'P-1']);
  await expect(page.getByRole('region', { name: 'Odpowiedź' })).toContainText(`Zginanie ${procent(sprawdzenie(policz(belka), 'zginanie').wytezenie)}`);
});

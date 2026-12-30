import { ugiecieWCzasie } from '@strzemie/silnik';
import { pl, policz, procent, sprawdzenie, STARTOWA } from './silnik.ts';
import { expect, odpowiedz, test } from './zaplecze.ts';

test('ugięcie w czasie: od warunku przez wykres z zakresem do każdej policzonej chwili, z liczbami silnika', async ({ page }) => {
  const wynik = policz(STARTOWA);
  const { czasy, czesci: [czesc] } = ugiecieWCzasie(wynik)!;
  const mm = (v: number) => pl(v, v < 10 ? 1 : 0);
  const zdanie = (dni: number, slowa: string) => {
    const i = czasy.indexOf(dni);
    return `${slowa}: ${mm(czesc!.w[i]!)} mm, zwykle od ${mm(czesc!.od[i]!)} do ${mm(czesc!.do[i]!)} mm`;
  };
  await page.goto('/');
  await odpowiedz(page).getByRole('button').click();
  await page.getByRole('button', { name: `Ugięcie ${procent(sprawdzenie(wynik, 'sgu-ugiecie-1').wytezenie)}` }).click();
  const suwak = page.getByRole('slider', { name: 'Czas od obciążenia' });
  // Nikt o czas nie pytał, więc wykresu jeszcze nie ma.
  await expect(suwak).toBeHidden();
  await page.getByRole('button', { name: 'Ugięcie w czasie' }).click();
  await expect(page.getByText(zdanie(50 * 365, 'Po 50 latach'), { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Ugięcie w czasie\. .* Granica 24 mm\.$/ })).toBeVisible();
  await expect(page.getByText('zaraz po obciążeniu podaje średnio o połowę za dużo')).toBeVisible();
  await suwak.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await expect(page.getByText(zdanie(365, 'Po roku'), { exact: true })).toBeVisible();
  await page.keyboard.press('Home');
  await expect(page.getByText(`Zaraz po obciążeniu: ${mm(czesc!.w[0]!)} mm, zwykle mniej`, { exact: true })).toBeVisible();
});

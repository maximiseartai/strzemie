import { proba } from '@strzemie/silnik';
import { pl, STARTOWA } from './silnik.ts';
import { expect, otworzWidok, test } from './zaplecze.ts';

test('próba przechodzi przez zdarzenia z silnika, a suwak wraca do całej belki', async ({ page }) => {
  const wynik = proba(STARTOWA, { materialy: 'srednie' });
  if (!wynik.ok) throw new Error(wynik.powod);
  const { zdarzenia } = wynik.proba;
  const zdarzenie = (rodzaj: string) => zdarzenia.find((z) => z.rodzaj === rodzaj)!;
  await page.goto('/');
  await otworzWidok(page, 'Próba');
  const suwak = page.getByRole('slider', { name: 'Obciążenie' });
  const obciazenie = (mnoznik: number) => page.getByText(`obciążenie ${pl(100 * mnoznik, 0)}%`, { exact: true });
  // Na starcie próba stoi przy obciążeniu z projektu.
  await expect(obciazenie(1)).toBeVisible();

  for (const [nazwa, rodzaj] of [['Dolne pręty płyną', 'uplastycznienie'], ['Pierwsza rysa', 'zarysowanie']] as const) {
    await page.getByRole('button', { name: nazwa }).click();
    // Program staje odrobinę za zdarzeniem, żeby było je już widać.
    await expect(obciazenie(zdarzenie(rodzaj).mnoznik * 1.002)).toBeVisible();
    await expect(suwak).toHaveAttribute('aria-valuetext', zdarzenie(rodzaj).opis);
  }
  await suwak.fill('0');
  await expect(obciazenie(0)).toBeVisible();
  await expect(suwak).toHaveAttribute('aria-valuetext', 'Belka jest jeszcze cała, bez rys.');
  // Strzałka przeskakuje do następnego zdarzenia.
  await suwak.press('ArrowRight');
  await expect(obciazenie(zdarzenie('zarysowanie').mnoznik)).toBeVisible();

  await page.getByRole('button', { name: 'Pęka', exact: true }).click();
  await suwak.fill('1000');
  await expect(suwak).toHaveAttribute('aria-valuetext', /^Pękła w /);
  await page.getByRole('button', { name: 'Pierwsza rysa' }).click();
  await expect(obciazenie(zdarzenie('zarysowanie').mnoznik * 1.002)).toBeVisible();
});

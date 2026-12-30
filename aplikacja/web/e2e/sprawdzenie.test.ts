import { expect, odpowiedz, test, zMenu } from './zaplecze.ts';

test('dowody mają liczby ze źródła i z programu, a belka z książki otwiera się z tą samą nośnością', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Dokładność programu');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Program liczy dobrze\. Od\sinnych różni się średnio o\smniej niż 0,\d%\.$/);
  await expect(page.getByRole('heading', { name: 'Te same belki policzone w innych programach' })).toBeVisible();
  // Pękanie prawdziwej belki to druga sprawa. Każdy rodzaj zniszczenia ma na osiach jedną wielkość.
  await page.getByRole('button', { name: /^Laboratoria/ }).click();
  await expect(page.getByRole('group', { name: /Moment, przy którym pękła w laboratorium, kNm\. W poziomie: Moment przewidziany przez program, kNm/ })).toBeVisible();
  await page.getByRole('button', { name: 'Ścinanie', exact: true }).click();
  await expect(page.getByRole('group', { name: /Siła, przy której pękła w laboratorium, kN\./ })).toBeVisible();
  await page.getByRole('button', { name: /^Książki/ }).click();
  await page.getByRole('button', { name: /^Zginanie/ }).click();
  const przyklad = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Otwórz belkę' }) }).first();
  const naLiczbe = (tekst: string, wzor: RegExp) => Number(wzor.exec(tekst)![1]!.replace(',', '.'));
  const wDowodzie = naLiczbe((await przyklad.textContent())!, /program\s*(\d+,\d)/);
  await przyklad.getByRole('button', { name: 'Otwórz belkę' }).click();
  // Silnik liczy otwartą belkę od nowa. Książka podaje samo pole prętów, a belka ma pręty handlowe, stąd dopuszczalna różnica 0,5%.
  const naglowek = page.getByRole('button', { name: /^Zginanie.+ kNm/, expanded: true });
  await expect(naglowek).toBeVisible();
  expect(Math.abs(naLiczbe((await naglowek.textContent())!, /[≤>]\s(\d+,\d)/) / wDowodzie - 1)).toBeLessThan(0.005);
  await page.getByRole('button', { name: 'Wróć do tamtej' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma, zapas 37%$/);
});

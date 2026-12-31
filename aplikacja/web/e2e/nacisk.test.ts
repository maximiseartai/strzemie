import type { Page } from '@playwright/test';
import { czteryCyfry } from '@strzemie/metody';
import { naciskFundamentu, najwezszaPodstawa, silyZNaprezen, type FundamentZBryl } from '@strzemie/silnik';
import { PRZYKLADY } from '../src/nacisk/stan.ts';
import { bezUwag } from './axe.ts';
import { expect, przeciagnij, test, wpisz, zMenu } from './zaplecze.ts';

const zdanie = (page: Page) => page.getByRole('region', { name: 'Odpowiedź' });

async function wybierz(page: Page, lista: string, opcja: string): Promise<void> {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
  await expect(page.getByRole('option')).toHaveCount(0);
}

const najwiekszy = (f: FundamentZBryl): string => `${czteryCyfry(naciskFundamentu(f).odpor!.max)} kPa`;

test('ściana oporowa: część podstawy się odrywa, a przesunięty mur wraca do rdzenia', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Nacisk na grunt');

  const sciana: FundamentZBryl = PRZYKLADY.sciana.fundament;
  const { odpor } = naciskFundamentu(sciana);
  await expect(zdanie(page)).toContainText(najwiekszy(sciana));
  await expect(zdanie(page)).toContainText(`dociska tylko na ${czteryCyfry(odpor!.udzial * 1.6)} m z 1,6 m`);

  const mur = page.getByRole('slider', { name: 'Bryła 1, miejsce', exact: true });
  await mur.focus();

  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');

  await expect(mur).toHaveAttribute('aria-valuenow', '0.3');
  const wRdzeniu = { ...sciana, bryly: sciana.bryly.map((b) => ({ ...b, srodek: { L: 0.3, B: 0 } })) };
  await expect(zdanie(page)).toContainText(najwiekszy(wRdzeniu));
  await expect(zdanie(page)).toContainText('dociska cała podstawa');
});

test('siła na ukos: w rzucie przesuwa się ją ręką, a gdy wyjdzie za daleko, fundament się przewraca', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Nacisk na grunt');
  await wybierz(page, 'Układ', PRZYKLADY.slup.nazwa);
  await expect(zdanie(page)).toContainText(najwiekszy(PRZYKLADY.slup.fundament));
  await expect(zdanie(page)).toContainText('% podstawy');

  const sila = page.getByRole('slider', { name: 'Siła 1, miejsce w rzucie', exact: true });
  await sila.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const podstawa = await page.getByRole('group', { name: /^Podstawa z góry/ }).locator('rect').first().boundingBox();
  const metr = podstawa!.width / PRZYKLADY.slup.fundament.podstawa.L;
  await przeciagnij(page, sila.locator('circle').last(), -0.5 * metr, 0.35 * metr);
  expect(Number(await sila.getAttribute('aria-valuenow'))).toBeCloseTo(-0.5, 1);
  await expect(zdanie(page)).toContainText('dociska cała podstawa');

  await page.getByRole('button', { name: /^Siły/ }).click();
  await wpisz(page.getByRole('textbox', { name: 'Siła 1, w prawo, kN' }), '-60');
  await expect(zdanie(page)).toContainText('Fundament się przewróci');
});

test('pytania odwrotne: najwęższa podstawa i siły z podanych nacisków', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Nacisk na grunt');
  await wybierz(page, 'Układ', PRZYKLADY.mur.nazwa);
  await wybierz(page, 'Szukane', 'Szerokość, przy której nic się nie odrywa');

  const { szerokosc } = najwezszaPodstawa(PRZYKLADY.mur.fundament)!;
  await expect(zdanie(page).getByRole('heading')).toContainText(`b = ${czteryCyfry(szerokosc)} m`);
  await page.getByRole('button', { name: 'Ustaw ją i pokaż nacisk' }).click();
  await expect(zdanie(page)).toContainText('dociska cała podstawa');

  await wybierz(page, 'Szukane', 'Siły z podanych nacisków');
  await wpisz(page.getByRole('textbox', { name: 'Z lewej, kPa' }), '80');
  await wpisz(page.getByRole('textbox', { name: 'Z prawej, kPa' }), '40');
  const sily = silyZNaprezen({ L: Math.ceil(szerokosc * 100) / 100, B: 1 }, { leweKPa: 80, praweKPa: 40 });
  await expect(zdanie(page).getByRole('heading')).toContainText(`N = ${czteryCyfry(sily.N)} kN`);
  await expect(zdanie(page).getByRole('heading')).toContainText(`M = ${czteryCyfry(-sily.M)} kNm`);
});

test('strona nacisku nie ma błędów dostępności', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Nacisk na grunt');
  await page.getByRole('button', { name: /^Bryły na płycie/ }).click();
  await bezUwag(page, 'nacisk na grunt', { takzeLekkie: true });
});

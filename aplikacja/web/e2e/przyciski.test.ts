import { expect, otworzWidok, test } from './zaplecze.ts';
import { bledyWygladu } from './wyglad-przyciskow.ts';

test('wykresy, tabela i linie wpływu: przycisk zostaje na miejscu, a drugi klik albo zakładka wraca', async ({ page }) => {
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');
  const moment = page.getByRole('img', { name: /^Moment zginający/ });

  for (const nazwa of ['Tabela', 'Linie wpływu']) {
    const przycisk = page.getByRole('button', { name: nazwa, exact: true });
    await przycisk.click();
    await expect(przycisk).toHaveAttribute('aria-pressed', 'true');
    await expect(moment).toBeHidden();
    await przycisk.click();
    await expect(moment).toBeVisible();
    await przycisk.click();
    await otworzWidok(page, 'Wykresy');
    await expect(moment).toBeVisible();
  }
});

test('miernik widzi tekst, który reaguje na klik, i rzecz podobną do przycisku, która nic nie robi', async ({ page }) => {
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');
  await expect(page.getByRole('button', { name: 'Tabela' })).toBeVisible();
  expect(await bledyWygladu(page)).toEqual([]);

  await page.getByRole('main').first().evaluate((main) => {
    const wzor = getComputedStyle(document.querySelector('main button[aria-pressed]')!);

    const dodaj = (znacznik: string, tekst: string, styl: string): void => {
      const el = document.createElement(znacznik);
      el.textContent = tekst;
      el.style.cssText = `position: relative; display: inline-block; ${styl}`;
      main.prepend(el);
    };

    dodaj('button', 'Spełnione', 'border: 0; background: transparent');
    dodaj('p', 'Udaje przycisk', `background: ${wzor.backgroundColor}; border-radius: 6px; height: 32px`);
    dodaj('p', 'Udaje odnośnik', 'text-decoration: underline');
    dodaj('p', 'Ma rączkę', 'cursor: pointer');
    dodaj('button', 'Wykresy', 'border: 1px solid');
    dodaj('button', '2 przekroczone', `background: ${wzor.backgroundColor}`);
    dodaj('button', 'Rysunki pokazują obciążenia', `background: ${wzor.backgroundColor}`);
  });

  const bledy = (await bledyWygladu(page)).join('\n');

  for (const zdanie of ['wygląda jak tekst, a reaguje na klik: „Spełnione”', 'wygląda jak przycisk, a nic nie robi: „Udaje przycisk”', 'podkreślone jak odnośnik, a nic nie robi: „Udaje odnośnik”', 'ma kursor przycisku, a nic nie robi: „Ma rączkę”', 'druga rzecz o nazwie zakładki: „Wykresy”', 'przycisk mówi, jak jest, a nie co zrobi: „2 przekroczone”', 'przycisk mówi, jak jest, a nie co zrobi: „Rysunki pokazują obciążenia”']) expect(bledy).toContain(zdanie);
});

test('miernik widzi niewidoczną rzecz nad przyciskiem i element wzoru, który wystaje z wiersza i łapie klik', async ({ page }) => {
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');
  await expect(page.getByRole('button', { name: 'Tabela' })).toBeVisible();
  expect(await bledyWygladu(page)).toEqual([]);

  await page.getByRole('main').first().evaluate((main) => {
    const dodaj = (html: string): void => {
      const el = document.createElement('div');
      el.style.cssText = 'position: relative; z-index: 9; display: inline-block';
      el.innerHTML = html;
      main.prepend(el);
    };

    dodaj('<button style="border: 1px solid">Zasłonięty</button><span class="szyba" style="position: absolute; inset: 0"></span>');
    dodaj('<span class="katex"><span class="katex-html"><span class="base" style="display: inline-block; height: 20px">wzór<span style="position: relative; top: -40px; display: inline-block; width: 20px; height: 20px"></span></span></span></span>');
  });

  const bledy = (await bledyWygladu(page)).join('\n');

  expect(bledy).toContain('niewidoczna rzecz zasłania przycisk: „” span.szyba nad „Zasłonięty”');
  expect(bledy).toContain('element wzoru wystaje poza wiersz i łapie klik: wzór');
});
